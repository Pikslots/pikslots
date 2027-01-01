import type { HasUpcomingBookingsErrorResponse } from '@pikslots/shared';
import axios from 'axios';
import { m } from '$lib/paraglide/messages';

export interface UpcomingBookings {
	bookings: number;
	classSessions: number;
}

/**
 * What still has to be cancelled or moved, when the API refused a delete for
 * it; null for any other error.
 */
export function upcomingBookingsBlockingDelete(error: unknown): UpcomingBookings | null {
	if (!axios.isAxiosError<HasUpcomingBookingsErrorResponse>(error)) return null;
	const body = error.response?.data;
	if (error.response?.status !== 409 || body?.kind !== 'has_upcoming_bookings') return null;
	return { bookings: body.upcomingBookings ?? 0, classSessions: body.upcomingClassSessions ?? 0 };
}

/** E.g. "2 upcoming bookings and 1 upcoming class session". */
export function describeUpcomingBookings(upcoming: UpcomingBookings): string {
	const parts: string[] = [];
	if (upcoming.bookings > 0)
		parts.push(m.delete_blocked_upcoming_bookings({ count: upcoming.bookings }));
	if (upcoming.classSessions > 0)
		parts.push(m.delete_blocked_upcoming_class_sessions({ count: upcoming.classSessions }));

	return parts.length === 2
		? m.delete_blocked_and({ first: parts[0], second: parts[1] })
		: parts[0];
}
