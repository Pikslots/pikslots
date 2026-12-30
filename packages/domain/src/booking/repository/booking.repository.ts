import type { InfrastructureError, Result } from '../../shared';
import type { BookingNotFoundError, BookingConflictError } from '../errors';
import type { Booking, BookingProps } from '../booking.entity';

export interface BookingRepository {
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
   * Claims the reminders that are due and returns their bookings: confirmed,
   * not deleted, assigned to a team member, starting within
   * [windowStartIso, windowEndIso), across all businesses, and not yet
   * reminded for that start time. Picking a booking and marking it reminded is
   * one step, so each booking is returned to one caller only, however many API
   * instances ask at once. A booking moved to another time is returned again.
   */
  claimRemindersDueBetween(
    windowStartIso: string,
    windowEndIso: string,
  ): Promise<Result<Booking[], InfrastructureError>>;
  update(booking: Booking): Promise<Result<void, BookingNotFoundError | InfrastructureError>>;
  delete(id: string): Promise<Result<void, BookingNotFoundError | InfrastructureError>>;
  /**
   * True when the team member already has a booking or runs a class session
   * overlapping [startTime, endTime). Other team members are not considered.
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
