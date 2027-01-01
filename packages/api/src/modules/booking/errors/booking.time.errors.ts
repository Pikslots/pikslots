import type { ValidationError } from '@pikslots/domain';

/**
 * Returned by register and edit when a booking's times are impossible: the
 * end is not after the start, or the booking is too long or too far ahead.
 * `message` is the reason from `Booking.timeRangeProblem`.
 */
export function bookingTimeNotAllowed(message: string): ValidationError {
  return {
    kind: 'validation',
    message,
    timestamp: new Date(),
  };
}
