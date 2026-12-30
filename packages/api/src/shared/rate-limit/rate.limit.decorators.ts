import { SetMetadata } from '@nestjs/common';

export const EMAIL_RATE_LIMIT = 'pikslots:email-rate-limit';
export const INVITE_RESEND_RATE_LIMIT = 'pikslots:invite-resend-rate-limit';
export const AUTH_RATE_LIMIT = 'pikslots:auth-rate-limit';
export const LOGIN_RATE_LIMIT = 'pikslots:login-rate-limit';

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

/**
 * For a route that takes a password or a one-time code, or sends one: login,
 * forgot password, the reset code and the invite code routes. Limits how often
 * one caller can call it per minute, so neither can be guessed at speed. The
 * route must use RateLimitGuard.
 */
export const AuthRateLimit = () => SetMetadata(AUTH_RATE_LIMIT, true);

/**
 * For the login route, with @AuthRateLimit(). Also limits attempts per
 * account (the body's `email`) per hour, whichever address they come from.
 */
export const LoginRateLimit = () => SetMetadata(LOGIN_RATE_LIMIT, true);
