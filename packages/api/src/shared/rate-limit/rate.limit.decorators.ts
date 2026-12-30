import { SetMetadata } from '@nestjs/common';

export const EMAIL_RATE_LIMIT = 'pikslots:email-rate-limit';
export const INVITE_RESEND_RATE_LIMIT = 'pikslots:invite-resend-rate-limit';

/**
 * For a public route that emails an address the caller types in. On top of
 * the general limit it gets the stricter email limits: per caller, and per
 * business (read from the route's `businessSlug`), so a script can't flood a
 * business's customers. The controller or route must use RateLimitGuard.
 */
export const EmailRateLimit = () => SetMetadata(EMAIL_RATE_LIMIT, true);

/**
 * For the route that resends an invite. Limits how often one invited user
 * (the route's `userId`) can be emailed, per minute and per hour, whoever
 * presses the button. The route must use RateLimitGuard.
 */
export const InviteResendRateLimit = () =>
  SetMetadata(INVITE_RESEND_RATE_LIMIT, true);
