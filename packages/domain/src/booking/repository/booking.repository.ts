import type { InfrastructureError, Result } from '../../shared';
import type { BookingNotFoundError, BookingConflictError } from '../errors';
import type { Booking, BookingProps } from '../booking.entity';

/**
 * The reminders a booking can get, each sent once per start time:
 * - `customer`: to the customer, at the time the business set for customers
 * - `team`: to the assigned team member, at the time the business set for the team
 * - `personal`: in the app to the assigned team member, at the time they chose
 */
export type BookingReminderKind = 'customer' | 'team' | 'personal';

export interface ClaimDueBookingRemindersQuery {
  kind: BookingReminderKind;
  now: Date;
  graceMinutes: number; // how long after its reminder time a booking is still reminded
}

export interface ClaimedBookingReminder {
  booking: Booking;
  leadMinutes: number; // how long before the start the reminder was set to go out
}

/** Whose upcoming bookings `countUpcoming` counts. */
export interface UpcomingBookingsQuery {
  businessId: string;
  by: 'service' | 'customer' | 'user' | 'class';
  id: string; // the service, customer, team member or class id
  now: Date; // bookings and sessions ending after this count
}

export interface UpcomingBookingsCount {
  bookings: number;
  classSessions: number; // sessions the team member runs, the customer has a seat on, or of the class with guests; always 0 for a service
}

export interface BookingRepository {
  /**
   * Saves a new booking. Checking that the team member is free and saving are
   * one step: of several bookings for the same time arriving together, one is
   * saved and the others get `booking_conflict`. A booking saved as cancelled
   * or no-show holds no time, so it is saved without the check.
   */
  save(booking: Booking): Promise<Result<void, BookingConflictError | InfrastructureError>>;
  findById(id: string): Promise<Result<Booking | null, InfrastructureError>>;
  findAllByBusiness(
    businessId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>>;
  findAllByBusinessForUser(
    businessId: string,
    userId: string,
    startDateTime?: string,
    endDateTime?: string,
  ): Promise<Result<Booking[], InfrastructureError>>;
  findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<Booking[], InfrastructureError>>;
  /**
   * Claims the reminders of one kind that are due and returns their bookings:
   * confirmed, not deleted, across all businesses, whose reminder time (the
   * start minus the lead set by the business or the team member) fell within
   * the last `graceMinutes`, and not yet reminded for that start time.
   *
   * Picking a booking and marking it reminded is one step, so each booking is
   * returned to one caller only, however many API instances ask at once. A
   * booking moved to another time is returned again. A booking made or moved
   * when its reminder time had passed longer ago than the grace gets none.
   */
  claimDueReminders(
    query: ClaimDueBookingRemindersQuery,
  ): Promise<Result<ClaimedBookingReminder[], InfrastructureError>>;
  /** Updates a booking as given. Doesn't look at what else the team member has at that time. */
  update(booking: Booking): Promise<Result<void, BookingNotFoundError | InfrastructureError>>;
  /**
   * Updates a booking that moves to another time or team member. Checking that
   * the team member is free and saving are one step, as in `save`. Also for a
   * cancelled or no-show booking that is made active again.
   */
  updateIfFree(
    booking: Booking,
  ): Promise<Result<void, BookingNotFoundError | BookingConflictError | InfrastructureError>>;
  delete(id: string): Promise<Result<void, BookingNotFoundError | InfrastructureError>>;
  /**
   * Counts the bookings of a service, customer or team member that haven't
   * ended yet, leaving out cancelled, no-show and deleted ones. For a customer
   * or team member it also counts the class sessions not yet ended that the
   * customer has a seat on or the team member runs. A class has no bookings,
   * only its sessions not yet ended that have at least one guest. Cancelled
   * sessions never count.
   */
  countUpcoming(
    query: UpcomingBookingsQuery,
  ): Promise<Result<UpcomingBookingsCount, InfrastructureError>>;
  /**
   * True when the team member already has a booking or runs a class session
   * overlapping [startTime, endTime). Other team members are not considered,
   * and neither are cancelled or no-show bookings.
   */
  hasConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
  ): Promise<Result<boolean, InfrastructureError>>;
}

export const IBookingRepository = Symbol('IBookingRepository');
