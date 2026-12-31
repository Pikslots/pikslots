import { offersCustomerManageBookingLink } from '@pikslots/domain';
import type { Business } from '@pikslots/domain';
import { buildCustomerManageBookingUrl } from '../../../shared/customer-manage-booking/customer.manage.booking.link';
import type { CustomerManageBookingTokenService } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import type { BookingCustomerNotificationSnapshot } from '../../../shared/queue/jobs';

export interface CustomerManageBookingUrlInput {
  booking: BookingCustomerNotificationSnapshot;
  business: Business;
  tokens: CustomerManageBookingTokenService;
  frontendUrl: string; // FRONTEND_PUBLIC_URL
}

/**
 * The "Manage booking" button's link, or empty when the business lets
 * customers neither reschedule nor cancel. Class bookings have no manage
 * page yet. Each email gets a link for the booking's current time, so a
 * reschedule leaves only the newest email's link working.
 */
export function customerManageBookingUrlFor(
  input: CustomerManageBookingUrlInput,
): string {
  const { booking, business } = input;
  if (booking.isClass || !booking.bookingId) return '';
  if (!offersCustomerManageBookingLink(business.bookingSetup)) return '';

  const token = input.tokens.sign({
    bookingId: booking.bookingId,
    businessId: business.id,
    bookingStartTime: booking.bookingStartTime,
    bookingEndTime: booking.bookingEndTime,
  });
  return buildCustomerManageBookingUrl(input.frontendUrl, business.slug, token);
}
