import { buildBookingHostUrl } from 'src/shared/utils/booking.host.url';

/**
 * The "Manage booking" page on the business's booking page host, e.g.
 * `https://joes.pikslots.com/manage-booking?token=…`.
 */
export function buildCustomerManageBookingUrl(
  frontendPublicUrl: string,
  businessSlug: string,
  token: string,
): string {
  return buildBookingHostUrl(
    frontendPublicUrl,
    businessSlug,
    '/manage-booking',
    { token },
  );
}
