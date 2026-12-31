import type {
  BookingStatus,
  BookingStatusNotAllowedError,
} from '@pikslots/domain';

/**
 * Returned by register and edit when a booking that hasn't started is given a
 * status that says what happened at the visit.
 */
export function bookingStatusNotAllowed(
  status: BookingStatus,
  bookingStartTime: string,
): BookingStatusNotAllowedError {
  const name = status === 'no_show' ? 'a no-show' : status;
  return {
    kind: 'booking_status_not_allowed',
    status,
    bookingStartTime,
    message: `A booking can't be marked ${name} before it has started`,
    timestamp: new Date(),
  };
}
