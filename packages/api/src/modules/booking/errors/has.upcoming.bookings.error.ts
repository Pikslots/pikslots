import { HttpStatus } from '@nestjs/common';
import type {
  HasUpcomingBookingsError,
  UpcomingBookingsCount,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/**
 * The error a delete returns while `subject` (e.g. "This customer") still has
 * upcoming bookings or class sessions.
 */
export function hasUpcomingBookings(
  subject: string,
  count: UpcomingBookingsCount,
  howToFix = 'Cancel or move them',
): HasUpcomingBookingsError {
  const parts = [
    count.bookings > 0 &&
      plural(count.bookings, 'upcoming booking', 'upcoming bookings'),
    count.classSessions > 0 &&
      plural(
        count.classSessions,
        'upcoming class session',
        'upcoming class sessions',
      ),
  ].filter(Boolean);

  return {
    kind: 'has_upcoming_bookings',
    upcomingBookings: count.bookings,
    upcomingClassSessions: count.classSessions,
    message: `${subject} has ${parts.join(' and ')}. ${howToFix}, then try again.`,
    timestamp: new Date(),
  };
}

/**
 * The 409 for `has_upcoming_bookings`: `kind` and the counts let the dashboard
 * say what is left to cancel or move.
 */
export class HasUpcomingBookingsResponse extends PikslotsBaseErrorResponse {
  readonly kind = 'has_upcoming_bookings';
  readonly upcomingBookings: number;
  readonly upcomingClassSessions: number;

  constructor(error: HasUpcomingBookingsError) {
    super(error.message, HttpStatus.CONFLICT);
    this.upcomingBookings = error.upcomingBookings;
    this.upcomingClassSessions = error.upcomingClassSessions;
  }
}
