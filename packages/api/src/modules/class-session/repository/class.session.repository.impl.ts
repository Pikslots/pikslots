import { Inject, Injectable } from '@nestjs/common';
import {
  AlreadyJoinedClassSessionError,
  ClassSession,
  ClassSessionFullError,
  ClassSessionGuestSummary,
  ClassSessionNotFoundError,
  ClassSessionRepository,
  CustomFieldAnswer,
  err,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from 'src/shared/database/pikslots.database.module';
import { PikSlotsDatabase } from 'src/shared/database/schema';
import type { ClassSessionTableSelect } from 'src/shared/database/schema/class.session.table';
import { ClassSessionPersistenceMapper } from '../mappers/class.session.database.mapper';

const infrastructureError = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

@Injectable()
export class ClassSessionRepositoryImpl implements ClassSessionRepository {
  private readonly mapper = new ClassSessionPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    session: ClassSession,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db.transaction().execute(async (trx) => {
        await trx
          .insertInto('class_sessions')
          .values(this.mapper.domainToPersistence(session))
          .execute();

        const guests = this.mapper.guestsToPersistence(
          session,
          session.createdBy,
        );
        if (guests.length > 0) {
          await trx.insertInto('class_session_guests').values(guests).execute();
        }
      });
      return ok(undefined);
    } catch (cause) {
      return err(infrastructureError('Failed to save class session', cause));
    }
  }

  async update(
    session: ClassSession,
  ): Promise<Result<void, ClassSessionNotFoundError | InfrastructureError>> {
    try {
      const updated = await this.db.transaction().execute(async (trx) => {
        const result = await trx
          .updateTable('class_sessions')
          .set(this.mapper.domainToPersistence(session))
          .where('id', '=', session.id)
          .where('is_deleted', '=', false)
          .executeTakeFirst();

        if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0)) {
          return false;
        }

        // A soft-deleted session keeps its guest rows for history.
        if (session.isDeleted) return true;

        // Replace the guest list, keeping created_at/created_by of guests
        // who stay on the session.
        const keep = [...session.guestCustomerIds];
        let removeQuery = trx
          .deleteFrom('class_session_guests')
          .where('class_session_id', '=', session.id);
        if (keep.length > 0) {
          removeQuery = removeQuery.where('customer_id', 'not in', keep);
        }
        await removeQuery.execute();

        const guests = this.mapper.guestsToPersistence(
          session,
          session.updatedBy,
        );
        if (guests.length > 0) {
          await trx
            .insertInto('class_session_guests')
            .values(guests)
            .onConflict((oc) =>
              oc.columns(['class_session_id', 'customer_id']).doNothing(),
            )
            .execute();
        }
        return true;
      });

      if (!updated) {
        return err<ClassSessionNotFoundError>({
          kind: 'class_session_not_found',
          by: 'id',
          value: session.id,
          message: `Class session not found for id: ${session.id}`,
          timestamp: new Date(),
        });
      }
      return ok(undefined);
    } catch (cause) {
      return err(infrastructureError('Failed to update class session', cause));
    }
  }

  async findById(
    id: string,
  ): Promise<Result<ClassSession | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('class_sessions')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      const [session] = await this.withGuests([row]);
      return ok(session);
    } catch (cause) {
      return err(
        infrastructureError('Failed to find class session by id', cause),
      );
    }
  }

  async findAllByBusiness(
    businessId: string,
    startDateTime: string,
    endDateTime: string,
    userId?: string,
  ): Promise<Result<ClassSession[], InfrastructureError>> {
    try {
      let query = this.db
        .selectFrom('class_sessions')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .where('end_time', '>', new Date(startDateTime))
        .where('start_time', '<', new Date(endDateTime));

      if (userId) query = query.where('user_id', '=', userId);

      const rows = await query.orderBy('start_time', 'asc').execute();
      return ok(await this.withGuests(rows));
    } catch (cause) {
      return err(
        infrastructureError('Failed to find class sessions by business', cause),
      );
    }
  }

  async findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<ClassSession[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('class_sessions')
        .innerJoin(
          'class_session_guests',
          'class_session_guests.class_session_id',
          'class_sessions.id',
        )
        .selectAll('class_sessions')
        .where('class_sessions.business_id', '=', businessId)
        .where('class_session_guests.customer_id', '=', customerId)
        .where('class_sessions.is_deleted', '=', false)
        .orderBy('class_sessions.start_time', 'asc')
        .execute();

      return ok(await this.withGuests(rows));
    } catch (cause) {
      return err(
        infrastructureError('Failed to find class sessions by customer', cause),
      );
    }
  }

  async findGuestSummaries(
    sessionId: string,
  ): Promise<Result<ClassSessionGuestSummary[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('class_session_guests')
        .innerJoin(
          'customers',
          'customers.id',
          'class_session_guests.customer_id',
        )
        .select([
          'customers.id as customerId',
          'class_session_guests.booking_ref as bookingRef',
          'class_session_guests.custom_field_answers as customFieldAnswers',
          'customers.first_name as firstName',
          'customers.last_name as lastName',
          'customers.email as email',
          'customers.profile_image_url as profileImageUrl',
        ])
        .where('class_session_guests.class_session_id', '=', sessionId)
        .orderBy('class_session_guests.created_at', 'asc')
        .orderBy('customers.first_name', 'asc')
        .execute();

      return ok(
        rows.map((row) => ({
          customerId: row.customerId,
          bookingRef: row.bookingRef,
          fullName: { firstName: row.firstName, lastName: row.lastName },
          email: row.email,
          profileImageUrl: row.profileImageUrl,
          customFieldAnswers: row.customFieldAnswers ?? [],
        })),
      );
    } catch (cause) {
      return err(
        infrastructureError('Failed to find class session guests', cause),
      );
    }
  }

  async addGuestIfSeatAvailable(
    sessionId: string,
    customerId: string,
    addedBy: string,
    customFieldAnswers: CustomFieldAnswer[] = [],
    termsAcceptedAt: Date | null = null,
  ): Promise<
    Result<
      { bookingRef: string },
      | ClassSessionNotFoundError
      | ClassSessionFullError
      | AlreadyJoinedClassSessionError
      | InfrastructureError
    >
  > {
    try {
      type Outcome =
        | { kind: 'added'; bookingRef: string }
        | { kind: 'not_found' }
        | { kind: 'full'; seats: number }
        | { kind: 'already_joined' };

      const outcome = await this.db
        .transaction()
        .execute(async (trx): Promise<Outcome> => {
          // Locking the session row makes concurrent bookings for the same
          // session wait here, so the count below can't go stale.
          const session = await trx
            .selectFrom('class_sessions')
            .select(['id', 'business_id', 'seats'])
            .where('id', '=', sessionId)
            .where('is_deleted', '=', false)
            .forUpdate()
            .executeTakeFirst();

          if (!session) return { kind: 'not_found' };

          const existing = await trx
            .selectFrom('class_session_guests')
            .select('customer_id')
            .where('class_session_id', '=', sessionId)
            .execute();

          if (existing.some((row) => row.customer_id === customerId)) {
            return { kind: 'already_joined' };
          }
          if (existing.length >= session.seats) {
            return { kind: 'full', seats: session.seats };
          }

          const row = ClassSessionPersistenceMapper.guestRow(
            session.id,
            session.business_id,
            customerId,
            addedBy,
            new Date(),
            customFieldAnswers,
            termsAcceptedAt,
          );
          await trx.insertInto('class_session_guests').values(row).execute();
          return { kind: 'added', bookingRef: row.booking_ref };
        });

      switch (outcome.kind) {
        case 'added':
          return ok({ bookingRef: outcome.bookingRef });
        case 'not_found':
          return err<ClassSessionNotFoundError>({
            kind: 'class_session_not_found',
            by: 'id',
            value: sessionId,
            message: `Class session not found for id: ${sessionId}`,
            timestamp: new Date(),
          });
        case 'full':
          return err<ClassSessionFullError>({
            kind: 'class_session_full',
            sessionId,
            seats: outcome.seats,
            message: 'Every seat on this class session is taken',
            timestamp: new Date(),
          });
        case 'already_joined':
          return err<AlreadyJoinedClassSessionError>({
            kind: 'already_joined_class_session',
            sessionId,
            customerId,
            message: 'This customer has already booked this class session',
            timestamp: new Date(),
          });
      }
    } catch (cause) {
      return err(
        infrastructureError('Failed to add class session guest', cause),
      );
    }
  }

  async hasProviderConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeSessionId?: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    const start = new Date(startTime);
    const end = new Date(endTime);
    try {
      let sessions = this.db
        .selectFrom('class_sessions')
        .select('id')
        .where('business_id', '=', businessId)
        .where('user_id', '=', userId)
        .where('is_deleted', '=', false)
        .where('start_time', '<', end)
        .where('end_time', '>', start);
      if (excludeSessionId)
        sessions = sessions.where('id', '!=', excludeSessionId);

      const [session, booking] = await Promise.all([
        sessions.limit(1).executeTakeFirst(),
        this.db
          .selectFrom('bookings')
          .select('id')
          .where('business_id', '=', businessId)
          .where('user_id', '=', userId)
          .where('is_deleted', '=', false)
          .where('booking_start_time', '<', end)
          .where('booking_end_time', '>', start)
          .limit(1)
          .executeTakeFirst(),
      ]);
      return ok(session !== undefined || booking !== undefined);
    } catch (cause) {
      return err(
        infrastructureError('Failed to check the team member is free', cause),
      );
    }
  }

  async findExistingCustomerIds(
    customerIds: string[],
    businessId: string,
  ): Promise<Result<string[], InfrastructureError>> {
    if (customerIds.length === 0) return ok([]);
    try {
      const rows = await this.db
        .selectFrom('customers')
        .select('id')
        .where('id', 'in', customerIds)
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();
      return ok(rows.map((row) => row.id));
    } catch (cause) {
      return err(infrastructureError('Failed to look up customers', cause));
    }
  }

  /** Loads guest ids for each row in one query and maps rows to entities. */
  private async withGuests(
    rows: ClassSessionTableSelect[],
  ): Promise<ClassSession[]> {
    if (rows.length === 0) return [];

    const guestRows = await this.db
      .selectFrom('class_session_guests')
      .select(['class_session_id', 'customer_id'])
      .where(
        'class_session_id',
        'in',
        rows.map((row) => row.id),
      )
      .orderBy('created_at', 'asc')
      .execute();

    const guestsBySession = new Map<string, string[]>();
    for (const guest of guestRows) {
      const list = guestsBySession.get(guest.class_session_id) ?? [];
      list.push(guest.customer_id);
      guestsBySession.set(guest.class_session_id, list);
    }

    return rows.map((row) =>
      this.mapper.persistenceToDomain(row, guestsBySession.get(row.id) ?? []),
    );
  }
}
