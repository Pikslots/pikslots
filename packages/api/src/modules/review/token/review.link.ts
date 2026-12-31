import { buildBookingHostUrl } from '../../../shared/utils/booking.host.url';

/** The review page on the business's booking page host, e.g. `https://joes.pikslots.com/review?token=…`. */
export function buildReviewPageUrl(
  frontendPublicUrl: string,
  businessSlug: string,
  token: string,
): string {
  return buildBookingHostUrl(frontendPublicUrl, businessSlug, '/review', {
    token,
  });
}
