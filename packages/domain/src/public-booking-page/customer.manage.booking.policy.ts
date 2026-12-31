import type { BookingPolicies, BookingSetup } from '../business/value-objects/booking.vo';
import type { TimeUnit } from '../business/types';
import type { BookingStatus } from '../booking/booking.entity';

export type CustomerManageBookingAction = 'reschedule' | 'cancel';

/**
 * Why a customer can't reschedule or cancel from their booking link:
 * - `cancelled`: the booking is already cancelled
 * - `disabled`: the business switched the action off in its booking setup
 * - `started`: the booking has already started
 * - `too_late`: it starts sooner than the cancellation policy allows
 * - `no_email`: the customer has no email on file, so no code can be sent
 */
export type CustomerManageBookingBlockedReason =
  | 'cancelled'
  | 'disabled'
  | 'started'
  | 'too_late'
  | 'no_email';

export interface CustomerManageBookingActionState {
  allowed: boolean;
  blockedReason: CustomerManageBookingBlockedReason | null;
}

const MS_PER_UNIT: Record<Exclude<TimeUnit, 'months'>, number> = {
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
};

/**
 * The last moment a booking starting at `startIso` can still be changed under
 * the cancellation policy. With no policy, that is the start itself.
 */
export function lastChangeTime(
  startIso: string,
  cancellationPolicy: BookingPolicies['cancellationPolicy'],
): Date {
  const start = new Date(startIso);
  if (!cancellationPolicy || cancellationPolicy.value <= 0) return start;
  const { unit, value } = cancellationPolicy;
  if (unit === 'months') {
    const cutoff = new Date(start);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - value);
    return cutoff;
  }
  return new Date(start.getTime() - value * MS_PER_UNIT[unit]);
}

/**
 * Whether the customer may reschedule or cancel this booking right now.
 * Both actions follow the same cancellation policy, which the booking page
 * states as "cancel or reschedule up to … before the appointment".
 */
export function customerManageBookingActionState(
  action: CustomerManageBookingAction,
  booking: { bookingStartTime: string; status: BookingStatus },
  setup: Pick<BookingSetup, 'allowRescheduling' | 'allowCancellations'>,
  policies: Pick<BookingPolicies, 'cancellationPolicy'>,
  now: Date = new Date(),
): CustomerManageBookingActionState {
  if (booking.status === 'cancelled') return { allowed: false, blockedReason: 'cancelled' };

  const enabled = action === 'reschedule' ? setup.allowRescheduling : setup.allowCancellations;
  if (!enabled) return { allowed: false, blockedReason: 'disabled' };

  if (Date.parse(booking.bookingStartTime) <= now.getTime())
    return { allowed: false, blockedReason: 'started' };

  const cutoff = lastChangeTime(booking.bookingStartTime, policies.cancellationPolicy);
  if (cutoff.getTime() <= now.getTime()) return { allowed: false, blockedReason: 'too_late' };

  return { allowed: true, blockedReason: null };
}

/** True when the business lets customers do either action, so its emails carry the link. */
export function offersCustomerManageBookingLink(
  setup: Pick<BookingSetup, 'allowRescheduling' | 'allowCancellations'>,
): boolean {
  return setup.allowRescheduling || setup.allowCancellations;
}
