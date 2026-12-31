import type { ErrorShape } from '../../shared';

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
