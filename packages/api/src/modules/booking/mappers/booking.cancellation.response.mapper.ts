import type { BookingProps } from '@pikslots/domain';
import type { BookingCancellationResponse } from '@pikslots/shared';

/** Who cancelled the booking and when, for a response; null when nothing was recorded. */
export function toBookingCancellationResponse(
  booking: Pick<
    BookingProps,
    'cancelledAt' | 'cancelledBy' | 'cancelledByUserId'
  >,
): BookingCancellationResponse | null {
  if (!booking.cancelledAt) return null;

  return {
    at: booking.cancelledAt.toISOString(),
    by: booking.cancelledBy ?? null,
    userId: booking.cancelledByUserId ?? null,
  };
}
