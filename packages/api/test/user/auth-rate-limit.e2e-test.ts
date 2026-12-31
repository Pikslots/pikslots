import { ConfigService } from '@nestjs/config';

import { errorBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  acceptInvite,
  createBusiness,
  createStaffUser,
  extractInviteToken,
  extractOtp,
  waitForPasswordResetOtp,
  forgotPassword,
  inviteUser,
  inviteUserPayload,
  login,
  requestInviteOtp,
  resetPassword,
  tokenForRole,
  verifyPasswordResetOtp,
} from './support/user-fixtures';
import type { Env } from '../../src/shared/config/env';
import { INVITE_MAX_OTP_ATTEMPTS } from '../../src/shared/cache/invite/invite.otp.cache.service';
import { RateLimitSettings } from '../../src/shared/rate-limit/rate.limit.settings';

const GOOD_PASSWORD = 'NewPassword123!';
const TOO_SIMPLE_PASSWORD = 'aaaaaaaa';

/**
 * What stops passwords and one-time codes being guessed: the cap on wrong
 * invite codes, the rule for a new password, and the limit per caller on the
 * sign-in routes. Counted in real Redis.
 */
describe('Guessing passwords and codes', () => {
  const ctx = setupUserTestContext();

  let businessId: string;
  let ownerToken: string;

  /** Invites a user and asks for their code, as the invite page does. */
  async function invitedUserWithCode() {
    const payload = inviteUserPayload({ businessId });
    expect((await inviteUser(ctx, payload, ownerToken)).status).toBe(201);
    const token = extractInviteToken(ctx, payload.email);
    expect((await requestInviteOtp(ctx, token)).status).toBe(200);
    return { token, email: payload.email, otp: extractOtp(ctx, payload.email) };
  }

  const wrongCodeFor = (otp: string) =>
    otp === '000000' ? '111111' : '000000';

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
    ownerToken = await tokenForRole(
      ctx,
      'Business Owner',
      businessId,
      business.ownerId,
    );
  });

  describe('invite codes', () => {
    it('drops the code after the last allowed wrong guess, so the right one no longer works', async () => {
      const { token, otp } = await invitedUserWithCode();
      const wrong = wrongCodeFor(otp);

      for (let i = 1; i < INVITE_MAX_OTP_ATTEMPTS; i++) {
        const response = await acceptInvite(ctx, {
          token,
          otp: wrong,
          newPassword: GOOD_PASSWORD,
        });
        expect(response.status).toBe(422);
      }

      const last = await acceptInvite(ctx, {
        token,
        otp: wrong,
        newPassword: GOOD_PASSWORD,
      });
      expect(last.status).toBe(429);
      expect(errorBody(last).message).toBe(
        'Too many incorrect attempts. Please request a new code.',
      );

      const withRealCode = await acceptInvite(ctx, {
        token,
        otp,
        newPassword: GOOD_PASSWORD,
      });
      expect(withRealCode.status).toBe(422);
    });

    it('accepts a newly requested code after that', async () => {
      const { token, email, otp } = await invitedUserWithCode();
      const wrong = wrongCodeFor(otp);
      for (let i = 0; i < INVITE_MAX_OTP_ATTEMPTS; i++) {
        await acceptInvite(ctx, {
          token,
          otp: wrong,
          newPassword: GOOD_PASSWORD,
        });
      }

      expect((await requestInviteOtp(ctx, token)).status).toBe(200);
      const accepted = await acceptInvite(ctx, {
        token,
        otp: extractOtp(ctx, email),
        newPassword: GOOD_PASSWORD,
      });

      expect(accepted.status).toBe(200);
    });
  });

  describe('a new password', () => {
    it('is refused on the invite page when it repeats a few characters, and the code stays usable', async () => {
      const { token, otp } = await invitedUserWithCode();

      const refused = await acceptInvite(ctx, {
        token,
        otp,
        newPassword: TOO_SIMPLE_PASSWORD,
      });
      expect(refused.status).toBe(400);
      expect(errorBody(refused).message).toContain('Password is too simple');

      const accepted = await acceptInvite(ctx, {
        token,
        otp,
        newPassword: GOOD_PASSWORD,
      });
      expect(accepted.status).toBe(200);
    });

    it('is refused on password reset when it repeats a few characters', async () => {
      const { email } = await createStaffUser(ctx, businessId, 'Standard', {
        password: 'OldPassword123!',
      });
      expect((await forgotPassword(ctx, email)).status).toBe(200);
      const verified = await verifyPasswordResetOtp(ctx, {
        email,
        otp: await waitForPasswordResetOtp(ctx, email),
      });
      const { resetToken } = (verified.body as { data: { resetToken: string } })
        .data;

      const refused = await resetPassword(ctx, {
        resetToken,
        newPassword: TOO_SIMPLE_PASSWORD,
      });

      expect(refused.status).toBe(400);
      expect(errorBody(refused).message).toContain('Password is too simple');
    });

    it('still lets an account with an older, simple password sign in', async () => {
      const { email } = await createStaffUser(ctx, businessId, 'Standard', {
        password: TOO_SIMPLE_PASSWORD,
      });

      expect((await login(ctx, email, TOO_SIMPLE_PASSWORD)).status).toBe(200);
    });
  });

  // The suite runs with limits off (see load-test-env.ts); these switch them on.
  describe('limits per caller', () => {
    let perMinute: number;

    beforeAll(() => {
      perMinute = ctx.app
        .get<ConfigService<Env, true>>(ConfigService)
        .get('RATE_LIMIT_AUTH_PER_IP_PER_MINUTE', { infer: true });
      ctx.app.get(RateLimitSettings).enabled = true;
    });

    afterAll(() => {
      ctx.app.get(RateLimitSettings).enabled = false;
    });

    it('answers 429 to a login once a caller is past the limit for the minute', async () => {
      const { email } = await createStaffUser(ctx, businessId, 'Standard', {
        password: GOOD_PASSWORD,
      });

      for (let i = 0; i < perMinute; i++) {
        expect((await login(ctx, email, 'WrongPassword1!')).status).toBe(401);
      }
      const refused = await login(ctx, email, GOOD_PASSWORD);

      expect(refused.status).toBe(429);
      expect(errorBody(refused).message).toBe(
        'Too many attempts. Try again later.',
      );
    });

    it('answers 429 to a password reset request past the limit, and counts it apart from login', async () => {
      for (let i = 0; i < perMinute; i++) {
        expect((await forgotPassword(ctx, 'nobody@example.com')).status).toBe(
          200,
        );
      }

      expect((await forgotPassword(ctx, 'nobody@example.com')).status).toBe(
        429,
      );
    });

    it('answers 429 to invite code guesses past the limit', async () => {
      const statuses: number[] = [];
      for (let i = 0; i <= perMinute; i++) {
        const response = await acceptInvite(ctx, {
          token: 'not-a-token',
          otp: '000000',
          newPassword: GOOD_PASSWORD,
        });
        statuses.push(response.status);
      }

      expect(statuses.slice(0, perMinute)).not.toContain(429);
      expect(statuses[perMinute]).toBe(429);
    });
  });
});
