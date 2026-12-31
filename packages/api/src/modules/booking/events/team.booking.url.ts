import type { BookingTeamNotificationSnapshot } from '../../../shared/queue/jobs';

const BOOKINGS_PATH = '/home/bookings';

type LinkedBooking = Pick<
  BookingTeamNotificationSnapshot,
  'id' | 'isClass' | 'isDeleted'
>;

/**
 * Where a team member opens the booking in the app. The bookings page opens
 * the one named by `bookingId`. A class booking has no page of its own there,
 * and a deleted booking is gone from it, so their links stop at the bookings
 * page.
 */
export function teamBookingPath(booking: LinkedBooking): string {
  if (booking.isClass || booking.isDeleted) return BOOKINGS_PATH;
  return `${BOOKINGS_PATH}?bookingId=${encodeURIComponent(booking.id)}`;
}

/**
 * The same place as a full link, for an email's "View booking" button.
 * `frontendUrl` is FRONTEND_PUBLIC_URL. Empty for a deleted booking: the
 * email then has no button.
 */
export function teamBookingUrl(
  frontendUrl: string,
  booking: LinkedBooking,
): string {
  if (booking.isDeleted) return '';
  return `${frontendUrl.replace(/\/+$/, '')}${teamBookingPath(booking)}`;
}
