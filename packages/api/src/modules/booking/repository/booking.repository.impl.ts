import { Inject, Injectable } from '@nestjs/common';
import {
  CANCELLED_CLASS_SESSION_LABEL,
  Booking,
  BookingConflictError,
  BookingNotFoundError,
  BookingReminderKind,
  BookingRepository,
  ClaimDueBookingRemindersQuery,
  ClaimedBookingReminder,
  APPOINTMENT_REMINDER_MINUTES_BEFORE,
  MAX_REMINDER_LEAD_MINUTES,
  SLOT_FREEING_BOOKING_STATUSES,
  UpcomingBookingsCount,
  UpcomingBookingsQuery,
  err,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { Kysely, RawBuilder, sql } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import {
  lockProviderSchedule,
  providerIsBusy,
} from '../../../shared/database/provider.schedule';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import type { BookingTableSelect } from '../../../shared/database/schema/booking.table';
import { BookingPersistenceMapper } from '../mappers/booking.database.mapper';

const bookingConflict = (booking: Booking): BookingConflictError => ({
  kind: 'booking_conflict',
  message: 'This team member already has a booking or class at this time',
  timestamp: new Date(),
  startTime: booking.bookingStartTime,
  endTime: booking.bookingEndTime,
});

const notFound = (booking: Booking): BookingNotFoundError => ({
  kind: 'booking_not_found',
  by: 'id',
  value: booking.id,
  message: `Booking not found for id: ${booking.id}`,
  timestamp: new Date(),
});

const updateFailed = (cause: unknown): InfrastructureError => ({
  kind: 'infrastructure',
  message: 'Failed to update booking',
  timestamp: new Date(),
  cause,
});

interface ReminderClaim {
  column: 'reminded_for' | 'customer_reminded_for' | 'team_reminded_for'; // where this kind's reminder is marked sent
  settings: RawBuilder<unknown>; // the table holding the reminder setting, joined to the booking `b` and narrowed to rows with the reminder on. Starts the WHERE clause
  lead: RawBuilder<number>; // minutes before the start the reminder is set to go out
  maxLeadMinutes: number;
}

/** Where each kind of reminder gets its time from, and where it is marked sent. */
function reminderClaim(kind: BookingReminderKind): ReminderClaim {
  if (kind === 'personal') {
    return {
      column: 'reminded_for',
      settings: sql`users as s
        where s.id = b.user_id
        and s.is_deleted = false
        and s.status = 'active'
        and s.reminder_enabled`,
      lead: sql<number>`s.reminder_mins_before`,
      maxLeadMinutes: Math.max(...APPOINTMENT_REMINDER_MINUTES_BEFORE),
    };
  }

  const time =
    kind === 'customer'
      ? sql`s.customer_notifications -> 'bookingRemindersTime'`
      : sql`s.team_notifications -> 'bookingRemindersTime'`;

  return {
    column: kind === 'customer' ? 'customer_reminded_for' : 'team_reminded_for',
    settings: sql`businesses as s
      where s.id = b.business_id
      and s.is_deleted = false
      and (${time} ->> 'active')::boolean
      ${kind === 'team' ? sql`and b.user_id is not null` : sql``}`,
    // the same sum as the domain's reminderLeadMinutes
    lead: sql<number>`((${time} ->> 'value')::numeric::int * case ${time} ->> 'unit'
      when 'minutes' then 1
      when 'hours' then 60
      when 'days' then 1440
      when 'weeks' then 10080
      when 'months' then 43200
      else 0 end)`,
    maxLeadMinutes: MAX_REMINDER_LEAD_MINUTES,
  };
}

@Injectable()
export class BookingRepositoryImpl implements BookingRepository {
  private readonly mapper = new BookingPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async findAllByBusinessForUser(
    businessId: string,
    userId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    try {
      let query = this.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('user_id', '=', userId)
        .where('is_deleted', '=', false);

      if (startDateTime) {
        query = query.where('booking_end_time', '>', new Date(startDateTime));
      }
      if (endDateTime) {
        query = query.where('booking_start_time', '<', new Date(endDateTime));
      }

      const rows = await query.execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find bookings by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('customer_id', '=', customerId)
        .where('is_deleted', '=', false)
        .orderBy('booking_start_time', 'asc')
        .execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find bookings by customer',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async save(
    booking: Booking,
  ): Promise<Result<void, BookingConflictError | InfrastructureError>> {
    try {
      const values = this.mapper.domainToPersistence(booking);
      const userId = booking.userId;

      // a booking saved as cancelled or no-show holds no time, so nothing can be in its way
      if (!userId || !booking.blocksSlot()) {
        await this.db.insertInto('bookings').values(values).execute();
        return ok(undefined);
      }

      const saved = await this.db.transaction().execute(async (trx) => {
        await lockProviderSchedule(trx, userId);
        if (await providerIsBusy(trx, this.slotOf(booking, userId)))
          return false;
        await trx.insertInto('bookings').values(values).execute();
        return true;
      });

      return saved ? ok(undefined) : err(bookingConflict(booking));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save booking',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findById(
    id: string,
  ): Promise<Result<Booking | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      return ok(this.mapper.persistenceToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find booking by id',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByBusiness(
    businessId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    try {
      let query = this.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false);

      if (startDateTime) {
        query = query.where('booking_end_time', '>', new Date(startDateTime));
      }
      if (endDateTime) {
        query = query.where('booking_start_time', '<', new Date(endDateTime));
      }

      const rows = await query.execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find bookings by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async claimDueReminders(
    query: ClaimDueBookingRemindersQuery,
  ): Promise<Result<ClaimedBookingReminder[], InfrastructureError>> {
    try {
      const { column, settings, lead, maxLeadMinutes } = reminderClaim(
        query.kind,
      );
      const now = query.now;
      const graceStart = new Date(now.getTime() - query.graceMinutes * 60_000);
      const horizon = new Date(now.getTime() + maxLeadMinutes * 60_000); // no reminder is set earlier than this before a start, so the start time index bounds the scan
      const reminderTime = sql`b.booking_start_time - make_interval(mins => ${lead})`;

      // One UPDATE picks and marks the rows. A second instance running the
      // same statement waits on the row locks, then re-checks the column and
      // skips what the first one took.
      const result = await sql<BookingTableSelect & { lead_minutes: number }>`
        update bookings as b
        set ${sql.ref(column)} = b.booking_start_time
        from ${settings}
        and b.is_deleted = false
        and b.status = 'confirmed'
        and b.booking_start_time > ${now}
        and b.booking_start_time <= ${horizon}
        and ${reminderTime} <= ${now}
        and ${reminderTime} > ${graceStart}
        and b.${sql.ref(column)} is distinct from b.booking_start_time
        returning b.*, ${lead} as lead_minutes
      `.execute(this.db);

      return ok(
        result.rows.map((row) => ({
          booking: this.mapper.persistenceToDomain(row),
          leadMinutes: row.lead_minutes,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to claim the booking reminders that are due',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async update(
    booking: Booking,
  ): Promise<Result<void, BookingNotFoundError | InfrastructureError>> {
    try {
      const outcome = await this.writeUpdate(this.db, booking);
      return outcome === 'updated' ? ok(undefined) : err(notFound(booking));
    } catch (cause) {
      return err(updateFailed(cause));
    }
  }

  async updateIfFree(
    booking: Booking,
  ): Promise<
    Result<
      void,
      BookingNotFoundError | BookingConflictError | InfrastructureError
    >
  > {
    const userId = booking.userId;
    if (!userId || !booking.blocksSlot()) return this.update(booking);

    try {
      const outcome = await this.db.transaction().execute(async (trx) => {
        await lockProviderSchedule(trx, userId);
        const busy = await providerIsBusy(trx, {
          ...this.slotOf(booking, userId),
          excludeBookingId: booking.id,
        });
        return busy ? 'conflict' : this.writeUpdate(trx, booking);
      });

      if (outcome === 'conflict') return err(bookingConflict(booking));
      return outcome === 'updated' ? ok(undefined) : err(notFound(booking));
    } catch (cause) {
      return err(updateFailed(cause));
    }
  }

  private async writeUpdate(
    db: Kysely<PikSlotsDatabase>,
    booking: Booking,
  ): Promise<'updated' | 'not_found'> {
    const result = await db
      .updateTable('bookings')
      .set(this.mapper.domainToPersistence(booking))
      .where('id', '=', booking.id)
      .where('is_deleted', '=', false)
      .executeTakeFirst();

    return Number(result.numUpdatedRows ?? 0) > 0 ? 'updated' : 'not_found';
  }

  private slotOf(booking: Booking, userId: string) {
    return {
      businessId: booking.businessId,
      userId,
      startTime: booking.bookingStartTime,
      endTime: booking.bookingEndTime,
    };
  }

  async delete(
    id: string,
  ): Promise<Result<void, BookingNotFoundError | InfrastructureError>> {
    try {
      const result = await this.db
        .deleteFrom('bookings')
        .where('id', '=', id)
        .executeTakeFirst();

      if (!result.numDeletedRows || result.numDeletedRows === BigInt(0)) {
        return err<BookingNotFoundError>({
          kind: 'booking_not_found',
          by: 'id',
          value: id,
          message: `Booking not found for id: ${id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to delete booking',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async countUpcoming(
    query: UpcomingBookingsQuery,
  ): Promise<Result<UpcomingBookingsCount, InfrastructureError>> {
    try {
      if (query.by === 'class') {
        const row = await this.db
          .selectFrom('class_sessions as s')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('s.business_id', '=', query.businessId)
          .where('s.class_id', '=', query.id)
          .where('s.is_deleted', '=', false)
          .where('s.label', 'is distinct from', CANCELLED_CLASS_SESSION_LABEL)
          .where('s.end_time', '>', query.now)
          .where((eb) =>
            eb.exists(
              eb
                .selectFrom('class_session_guests as g')
                .select('g.class_session_id')
                .whereRef('g.class_session_id', '=', 's.id'),
            ),
          )
          .executeTakeFirstOrThrow();
        return ok({ bookings: 0, classSessions: Number(row.count) });
      }

      const column = (
        {
          service: 'service_id',
          customer: 'customer_id',
          user: 'user_id',
        } as const
      )[query.by];

      const bookings = await this.db
        .selectFrom('bookings')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('business_id', '=', query.businessId)
        .where(column, '=', query.id)
        .where('is_deleted', '=', false)
        .where('status', 'not in', [...SLOT_FREEING_BOOKING_STATUSES])
        .where('booking_end_time', '>', query.now)
        .executeTakeFirstOrThrow();

      let classSessions = 0;
      if (query.by === 'user') {
        const row = await this.db
          .selectFrom('class_sessions')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('business_id', '=', query.businessId)
          .where('user_id', '=', query.id)
          .where('is_deleted', '=', false)
          .where('label', 'is distinct from', CANCELLED_CLASS_SESSION_LABEL)
          .where('end_time', '>', query.now)
          .executeTakeFirstOrThrow();
        classSessions = Number(row.count);
      } else if (query.by === 'customer') {
        const row = await this.db
          .selectFrom('class_session_guests as g')
          .innerJoin('class_sessions as s', 's.id', 'g.class_session_id')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('g.business_id', '=', query.businessId)
          .where('g.customer_id', '=', query.id)
          .where('s.is_deleted', '=', false)
          .where('s.label', 'is distinct from', CANCELLED_CLASS_SESSION_LABEL)
          .where('s.end_time', '>', query.now)
          .executeTakeFirstOrThrow();
        classSessions = Number(row.count);
      }

      return ok({ bookings: Number(bookings.count), classSessions });
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to count upcoming bookings',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async hasConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      return ok(
        await providerIsBusy(this.db, {
          businessId,
          userId,
          startTime,
          endTime,
          excludeBookingId,
        }),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check booking conflict',
        timestamp: new Date(),
        cause,
      });
    }
  }
}
