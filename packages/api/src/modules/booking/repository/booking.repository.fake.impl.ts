// booking.repository.fake.impl.ts
import {
  Booking,
  BookingConflictError,
  BookingNotFoundError,
  BookingReminderKind,
  BookingRepository,
  ClaimDueBookingRemindersQuery,
  ClaimedBookingReminder,
  err,
  InfrastructureError,
  ok,
  Result,
  UpcomingBookingsCount,
  UpcomingBookingsQuery,
} from '@pikslots/domain';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';
import { BOOKING_TEST_DATA } from './booking.test.data';

/**
 * In-memory fake for BookingRepository, used for unit testing use cases.
 * Mirrors BookingRepositoryImpl's real query semantics exactly:
 * - findById, findAllByBusiness, findAllByBusinessForUser,
 *   findAllByBusinessForCustomer, and hasConflict all filter isDeleted
 *   (matches `where('is_deleted', '=', false)`).
 * - update and delete filter isDeleted and return BookingNotFoundError when
 *   no active row matches (matches `numUpdatedRows`/`numDeletedRows` checks).
 * - hasConflict uses strict overlap semantics: start < otherEnd AND end > otherStart
 *   (matches the real repo's `<`/`>` comparisons, not `<=`/`>=`), and supports
 *   excludeBookingId for self-exclusion during updates. It only looks at the
 *   given team member's bookings and class sessions, and skips cancelled
 *   and no-show bookings.
 * - countUpcoming counts bookings ending after `now` that aren't deleted,
 *   cancelled or no-show, and for a team member or customer the class
 *   sessions ending after `now` they run or have a seat on. For a class it
 *   counts only its sessions ending after `now` that have guests.
 */
const bookingConflict = (booking: Booking): BookingConflictError => ({
  kind: 'booking_conflict',
  message: 'This team member already has a booking or class at this time',
  timestamp: new Date(),
  startTime: booking.bookingStartTime,
  endTime: booking.bookingEndTime,
});

export class BookingRepositoryTestImpl implements BookingRepository {
  async save(
    booking: Booking,
  ): Promise<Result<void, BookingConflictError | InfrastructureError>> {
    await Promise.resolve('');

    if (this.isBusyFor(booking)) return err(bookingConflict(booking));

    BOOKING_TEST_DATA.push(booking);
    return ok(undefined);
  }

  async findById(
    id: string,
  ): Promise<Result<Booking | null, InfrastructureError>> {
    await Promise.resolve('');

    const found =
      BOOKING_TEST_DATA.find((b) => b.id === id && !b.isDeleted) ?? null;
    return ok(found);
  }

  async findAllByBusiness(
    businessId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    await Promise.resolve('');

    return ok(
      BOOKING_TEST_DATA.filter(
        (b) =>
          b.businessId === businessId &&
          !b.isDeleted &&
          this.isWithinRange(b, startDateTime, endDateTime),
      ),
    );
  }

  async findAllByBusinessForUser(
    businessId: string,
    userId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    await Promise.resolve('');

    return ok(
      BOOKING_TEST_DATA.filter(
        (b) =>
          b.businessId === businessId &&
          b.userId === userId &&
          !b.isDeleted &&
          this.isWithinRange(b, startDateTime, endDateTime),
      ),
    );
  }

  async findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<Booking[], InfrastructureError>> {
    await Promise.resolve('');

    return ok(
      BOOKING_TEST_DATA.filter(
        (b) =>
          b.businessId === businessId &&
          b.customerId === customerId &&
          !b.isDeleted,
      ).sort(
        (a, b) =>
          new Date(a.bookingStartTime).getTime() -
          new Date(b.bookingStartTime).getTime(),
      ),
    );
  }

  private isWithinRange(
    booking: Booking,
    startDateTime?: string,
    endDateTime?: string,
  ): boolean {
    if (
      startDateTime &&
      new Date(booking.bookingEndTime).getTime() <=
        new Date(startDateTime).getTime()
    ) {
      return false;
    }

    if (
      endDateTime &&
      new Date(booking.bookingStartTime).getTime() >=
        new Date(endDateTime).getTime()
    ) {
      return false;
    }

    return true;
  }

  private readonly remindedFor = new Map<string, string>(); // `${kind}:${booking id}` -> the start time that reminder was sent for

  reminderLeadMinutes: Record<BookingReminderKind, number> = {
    customer: 24 * 60,
    team: 24 * 60,
    personal: 10,
  }; // the fake has no businesses or users to read the times from; tests set them here

  async claimDueReminders(
    query: ClaimDueBookingRemindersQuery,
  ): Promise<Result<ClaimedBookingReminder[], InfrastructureError>> {
    await Promise.resolve('');

    const leadMinutes = this.reminderLeadMinutes[query.kind];
    const now = query.now.getTime();
    const graceStart = now - query.graceMinutes * 60_000;

    const due = BOOKING_TEST_DATA.filter((b) => {
      if (b.isDeleted) return false;
      if (query.kind !== 'customer' && !b.userId) return false;
      if (b.status !== 'confirmed') return false;
      if (this.remindedFor.get(`${query.kind}:${b.id}`) === b.bookingStartTime)
        return false;
      const startTime = new Date(b.bookingStartTime).getTime();
      const reminderTime = startTime - leadMinutes * 60_000;
      return (
        startTime > now && reminderTime <= now && reminderTime > graceStart
      );
    });
    due.forEach((b) =>
      this.remindedFor.set(`${query.kind}:${b.id}`, b.bookingStartTime),
    );

    return ok(due.map((booking) => ({ booking, leadMinutes })));
  }

  async updateIfFree(
    booking: Booking,
  ): Promise<
    Result<
      void,
      BookingNotFoundError | BookingConflictError | InfrastructureError
    >
  > {
    if (this.isBusyFor(booking, booking.id))
      return err(bookingConflict(booking));
    return this.update(booking);
  }

  async update(
    booking: Booking,
  ): Promise<Result<void, BookingNotFoundError | InfrastructureError>> {
    await Promise.resolve('');
    const index = BOOKING_TEST_DATA.findIndex(
      (b) => b.id === booking.id && !b.isDeleted,
    );
    if (index === -1) {
      return err<BookingNotFoundError>({
        kind: 'booking_not_found',
        by: 'id',
        value: booking.id,
        message: `Booking not found for id: ${booking.id}`,
        timestamp: new Date(),
      });
    }
    BOOKING_TEST_DATA[index] = booking;
    return ok(undefined);
  }

  async delete(
    id: string,
  ): Promise<Result<void, BookingNotFoundError | InfrastructureError>> {
    await Promise.resolve('');
    const index = BOOKING_TEST_DATA.findIndex((b) => b.id === id);
    if (index === -1) {
      return err<BookingNotFoundError>({
        kind: 'booking_not_found',
        by: 'id',
        value: id,
        message: `Booking not found for id: ${id}`,
        timestamp: new Date(),
      });
    }
    BOOKING_TEST_DATA.splice(index, 1);
    return ok(undefined);
  }

  /** As the real repository: the team member's time is checked as the booking is written. */
  private isBusyFor(booking: Booking, excludeBookingId?: string): boolean {
    if (!booking.userId || !booking.blocksSlot()) return false;
    return this.overlapsExisting(
      booking.businessId,
      booking.userId,
      booking.bookingStartTime,
      booking.bookingEndTime,
      excludeBookingId,
    );
  }

  async countUpcoming(
    query: UpcomingBookingsQuery,
  ): Promise<Result<UpcomingBookingsCount, InfrastructureError>> {
    await Promise.resolve('');
    const now = query.now.getTime();

    const ownerOf = (b: Booking): string | null =>
      query.by === 'service'
        ? b.serviceId
        : query.by === 'customer'
          ? b.customerId
          : query.by === 'user'
            ? b.userId
            : null; // a booking is never for a class

    const bookings = BOOKING_TEST_DATA.filter(
      (b) =>
        b.businessId === query.businessId &&
        ownerOf(b) === query.id &&
        !b.isDeleted &&
        b.blocksSlot() &&
        new Date(b.bookingEndTime).getTime() > now,
    ).length;

    const classSessions =
      query.by === 'service'
        ? 0
        : CLASS_SESSION_TEST_DATA.filter(
            (s) =>
              s.businessId === query.businessId &&
              !s.isDeleted &&
              !s.isCancelled &&
              new Date(s.endTime).getTime() > now &&
              (query.by === 'user'
                ? s.userId === query.id
                : query.by === 'class'
                  ? s.classId === query.id && s.guestCount > 0
                  : s.guestCustomerIds.includes(query.id)),
          ).length;

    return ok({ bookings, classSessions });
  }

  async hasConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve('');
    return ok(
      this.overlapsExisting(
        businessId,
        userId,
        startTime,
        endTime,
        excludeBookingId,
      ),
    );
  }

  private overlapsExisting(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
  ): boolean {
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();

    const conflict = BOOKING_TEST_DATA.some((b) => {
      if (b.businessId !== businessId) return false;
      if (b.userId !== userId) return false;
      if (b.isDeleted || !b.blocksSlot()) return false;
      if (excludeBookingId && b.id === excludeBookingId) return false;

      const existingStart = new Date(b.bookingStartTime).getTime();
      const existingEnd = new Date(b.bookingEndTime).getTime();

      // matches real repo: booking_start_time < endTime AND booking_end_time > startTime
      return existingStart < end && existingEnd > start;
    });

    const classConflict = CLASS_SESSION_TEST_DATA.some(
      (s) =>
        s.businessId === businessId &&
        s.userId === userId &&
        !s.isDeleted &&
        !s.isCancelled &&
        new Date(s.startTime).getTime() < end &&
        new Date(s.endTime).getTime() > start,
    );

    return conflict || classConflict;
  }
}
