import { Inject, Injectable } from '@nestjs/common';
import {
  CANCELLED_CLASS_SESSION_LABEL,
  BusinessDetails,
  err,
  InfrastructureError,
  ok,
  PublicBookingPageRepository,
  PublicClass,
  PublicClassSession,
  Result,
  Services,
  TeamMemberDetails,
} from '@pikslots/domain';
import { Kysely, sql } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { PublicBookingPagePresistenceMapper } from '../mappers/public.booking.page.database.mapper';

@Injectable()
export class PublicBookingPageRepositoryImpl implements PublicBookingPageRepository {
  private PesistenceMapper = new PublicBookingPagePresistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async findBusinessDetailsByBusinessSlug(
    businessSlug: string,
  ): Promise<Result<BusinessDetails | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('businesses')
        .selectAll()
        .where('slug', '=', businessSlug)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);
      return ok(this.PesistenceMapper.businessToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find business by slug',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllServiceDetailsByBusinessId(
    businessId: string,
  ): Promise<Result<Services[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('services')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(rows.map((row) => this.PesistenceMapper.serviceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find services by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllServiceGroupDetailsByBusinessId(
    businessId: string,
  ): Promise<Result<{ id: string; name: string }[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('service_groups')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) => this.PesistenceMapper.serviceGroupToDomain(row)),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find service groups by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllServiceGroupAssingmentByBusinessId(
    businessId: string,
  ): Promise<
    Result<
      { id: string; serviceId: string; serviceGroupId: string }[],
      InfrastructureError
    >
  > {
    try {
      const rows = await this.db
        .selectFrom('service_group_assignments')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) =>
          this.PesistenceMapper.serviceGroupAssignmentToDomain(row),
        ),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find assignments by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllTeamMembersByBusinessId(
    businessId: string,
  ): Promise<Result<TeamMemberDetails[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('users')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .where('status', '=', 'active') // suspended, inactive and not-yet-joined members can't be booked
        .execute();

      return ok(rows.map((row) => this.PesistenceMapper.userToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find team members by business',
        timestamp: new Date(),
        cause,
      });
    }
  }
  async findAllServiceUserAssignmentByBusinessId(
    businessId: string,
  ): Promise<
    Result<
      { id: string; serviceId: string; userId: string }[],
      InfrastructureError
    >
  > {
    try {
      const rows = await this.db
        .selectFrom('service_user_assignments')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) => this.PesistenceMapper.serviceUserAssignment(row)),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find assignments by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findBookableClassesByBusinessId(
    businessId: string,
    startIso: string,
    endIso: string,
  ): Promise<Result<PublicClass[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('classes')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .where('is_hidden_from_booking_page', '=', false)
        .where((eb) =>
          eb.exists(
            eb
              .selectFrom('class_sessions')
              .select('class_sessions.id')
              .whereRef('class_sessions.class_id', '=', 'classes.id')
              .where('class_sessions.is_deleted', '=', false)
              .where(
                'class_sessions.label',
                'is distinct from',
                CANCELLED_CLASS_SESSION_LABEL,
              )
              .where('class_sessions.start_time', '>=', new Date(startIso))
              .where('class_sessions.start_time', '<', new Date(endIso)),
          ),
        )
        .orderBy('title', 'asc')
        .execute();

      return ok(rows.map((row) => this.PesistenceMapper.classToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find bookable classes by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllClassGroupDetailsByBusinessId(
    businessId: string,
  ): Promise<Result<{ id: string; name: string }[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('class_groups')
        .select(['id', 'name'])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(rows);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find class groups by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllClassGroupAssignmentByBusinessId(
    businessId: string,
  ): Promise<
    Result<{ classId: string; classGroupId: string }[], InfrastructureError>
  > {
    try {
      const rows = await this.db
        .selectFrom('class_group_assignments')
        .select(['class_id', 'class_group_id'])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) => ({
          classId: row.class_id,
          classGroupId: row.class_group_id,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find class group assignments by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findClassByIdForBusiness(
    classId: string,
    businessId: string,
  ): Promise<Result<PublicClass | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('classes')
        .selectAll()
        .where('id', '=', classId)
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      return ok(row ? this.PesistenceMapper.classToDomain(row) : null);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find class by id',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findClassSessionsForClass(
    classId: string,
    startIso: string,
    endIso: string,
  ): Promise<Result<PublicClassSession[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('class_sessions')
        .innerJoin('users', 'users.id', 'class_sessions.user_id')
        .select([
          'class_sessions.id as id',
          'class_sessions.start_time as startTime',
          'class_sessions.end_time as endTime',
          'class_sessions.cost as cost',
          'class_sessions.duration_in_mins as durationInMins',
          'class_sessions.seats as seats',
          'users.id as providerId',
          'users.first_name as providerFirstName',
          'users.last_name as providerLastName',
          'users.avatar_url as providerAvatarUrl',
          (eb) =>
            eb
              .selectFrom('class_session_guests')
              .select(sql<number>`count(*)::int`.as('count'))
              .whereRef(
                'class_session_guests.class_session_id',
                '=',
                'class_sessions.id',
              )
              .as('guestCount'),
        ])
        .where('class_sessions.class_id', '=', classId)
        .where(
          'class_sessions.label',
          'is distinct from',
          CANCELLED_CLASS_SESSION_LABEL,
        )
        .where('class_sessions.is_deleted', '=', false)
        .where('class_sessions.start_time', '>=', new Date(startIso))
        .where('class_sessions.start_time', '<', new Date(endIso))
        .orderBy('class_sessions.start_time', 'asc')
        .execute();

      return ok(
        rows.map((row) => ({
          id: row.id,
          startTime: row.startTime.toISOString(),
          endTime: row.endTime.toISOString(),
          cost: row.cost,
          durationInMins: row.durationInMins,
          seats: row.seats,
          seatsLeft: Math.max(0, row.seats - Number(row.guestCount ?? 0)),
          provider: {
            id: row.providerId,
            firstName: row.providerFirstName,
            lastName: row.providerLastName,
            avatarUrl: row.providerAvatarUrl ?? null,
          },
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find class sessions for class',
        timestamp: new Date(),
        cause,
      });
    }
  }
}
