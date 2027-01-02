import type { ErrorShape } from '../../shared';
import type { BookingStatus } from '../booking.entity';

/**
 * No booking was found for the given lookup value.
 * @example { kind: 'booking_not_found', by: 'id', value: 'bkg_01j...' }
 */
export type BookingNotFoundError = ErrorShape & {
  kind: 'booking_not_found';
  by: 'id';
  value: string;
};

/**
 * The requested time slot overlaps with an existing booking for the same business.
 * @example { kind: 'booking_conflict', startTime: '...', endTime: '...' }
 */
export type BookingConflictError = ErrorShape & {
  kind: 'booking_conflict';
  startTime: string;
  endTime: string;
};

/** Why a team member can't take a booking at a time, apart from other bookings. */
export type TeamMemberUnavailableReason = 'outside_working_hours' | 'break' | 'time_off';

/**
 * The requested time is outside the team member's working hours, or during
 * their break or time off. Staff can book it anyway; a customer can't.
 * @example { kind: 'team_member_unavailable', reasons: ['time_off'], startTime: '...', endTime: '...' }
 */
export type TeamMemberUnavailableError = ErrorShape & {
  kind: 'team_member_unavailable';
  reasons: TeamMemberUnavailableReason[];
  startTime: string;
  endTime: string;
};

/**
 * The booking can't have this status yet: Completed and No Show are only for a
 * booking that has started.
 * @example { kind: 'booking_status_not_allowed', status: 'completed', bookingStartTime: '...' }
 */
export type BookingStatusNotAllowedError = ErrorShape & {
  kind: 'booking_status_not_allowed';
  status: BookingStatus;
  bookingStartTime: string;
};

/**
 * A service, customer or team member can't be deleted while it has upcoming
 * bookings: they have to be cancelled or moved first. Past, cancelled and
 * no-show bookings don't count. The same goes for a class with upcoming
 * sessions that have guests.
 * @example { kind: 'has_upcoming_bookings', upcomingBookings: 3, upcomingClassSessions: 1 }
 */
export type HasUpcomingBookingsError = ErrorShape & {
  kind: 'has_upcoming_bookings';
  upcomingBookings: number;
  upcomingClassSessions: number; // sessions the team member runs, the customer has a seat on, or of the class with guests; always 0 for a service
};
