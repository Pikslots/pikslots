import { m } from '$lib/paraglide/messages';
import {
	AFTER_START_BOOKING_STATUSES,
	type BookingCancellationResponse,
	type BookingStatus
} from '@pikslots/shared';

export const BOOKING_STATUS_COLORS: Record<BookingStatus, string> = {
	pending: '#f59e0b',
	confirmed: '#22c55e',
	completed: '#3b82f6',
	cancelled: '#ef4444',
	no_show: '#a855f7'
};

const BOOKING_STATUS_TEXT: Record<BookingStatus, () => string> = {
	pending: () => m.booking_status_pending(),
	confirmed: () => m.booking_status_confirmed(),
	completed: () => m.booking_status_completed(),
	cancelled: () => m.booking_status_cancelled(),
	no_show: () => m.booking_status_no_show()
};

export function bookingStatusText(status: BookingStatus): string {
	return BOOKING_STATUS_TEXT[status]();
}

/** True for a cancelled or no-show booking: it stays on the calendar, but its time is free again. */
export function bookingStatusFreesSlot(status: BookingStatus): boolean {
	return status === 'cancelled' || status === 'no_show';
}

/**
 * Whether a booking starting at `start` can have `status` now. Completed and
 * No Show say what happened at the visit, so the API refuses them before the
 * start. With no start picked yet, every status is offered.
 */
export function bookingStatusAllowedAt(
	status: BookingStatus,
	start: Date | null,
	now: Date = new Date()
): boolean {
	if (!AFTER_START_BOOKING_STATUSES.includes(status)) return true;
	return !start || start.getTime() <= now.getTime();
}

/**
 * Who cancelled a booking, as a sentence: the customer from their booking
 * link, or the team member by name. Empty when the booking isn't cancelled or
 * nothing was recorded, as on bookings cancelled before this was kept.
 *
 * `memberName` looks a team member up by id; without a name, the sentence
 * says only that the team cancelled it.
 */
export function bookingCancelledByText(
	cancellation: BookingCancellationResponse | null | undefined,
	memberName: (userId: string) => string | undefined
): string {
	if (!cancellation?.by) return '';
	if (cancellation.by === 'customer') return m.booking_cancelled_by_customer();
	const name = cancellation.userId ? memberName(cancellation.userId) : undefined;
	return name ? m.booking_cancelled_by_member({ name }) : m.booking_cancelled_by_team();
}
