import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingConflictError,
  BookingNotFoundError,
  BookingRepository,
  err,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { Kysely, sql } from 'kysely';
import { PIKSLOTS_DB } from 'src/shared/database/pikslots.database.module';
import {
  lockProviderSchedule,
  providerIsBusy,
} from 'src/shared/database/provider.schedule';
import { PikSlotsDatabase } from 'src/shared/database/schema';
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

      if (!userId) {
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

  async claimRemindersDueBetween(
    windowStartIso: string,
    windowEndIso: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    try {
      // One UPDATE picks and marks the rows. A second instance running the
      // same statement waits on the row locks, then re-checks `reminded_for`
      // and skips what the first one took.
      const rows = await this.db
        .updateTable('bookings')
        .set({ reminded_for: sql.ref('booking_start_time') })
        .where('is_deleted', '=', false)
        .where('user_id', 'is not', null)
        .where('booking_start_time', '>=', new Date(windowStartIso))
        .where('booking_start_time', '<', new Date(windowEndIso))
        .where(sql<boolean>`lower(label) = 'confirmed'`)
        .where(sql<boolean>`reminded_for is distinct from booking_start_time`)
        .returningAll()
        .execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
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
    if (!userId) return this.update(booking);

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
