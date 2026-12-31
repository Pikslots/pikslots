import { USER_ENDPOINTS } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  waitForPasswordResetOtp,
  extractSessionCookie,
  forgotPassword,
  login,
  logout,
  resetPassword,
  setUserStatus,
  verifyPasswordResetOtp,
} from './support/user-fixtures';

describe(`POST ${USER_ENDPOINTS.FORGOT_PASSWORD} -> ${USER_ENDPOINTS.VERIFY_PASSWORD_RESET_OTP} -> ${USER_ENDPOINTS.RESET_PASSWORD}`, () => {
  const ctx = setupUserTestContext();

  const OLD_PASSWORD = 'OldPassword123!';
  const NEW_PASSWORD = 'NewPassword123!';

  it('runs the full flow: forgot -> verify-otp -> reset -> login with new password', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { email } = await createStaffUser(ctx, businessId, 'Standard', {
      password: OLD_PASSWORD,
    });
    const oldSessionCookie = extractSessionCookie(
      await login(ctx, email, OLD_PASSWORD),
    );

    await forgotPassword(ctx, email).then((res) =>
      expect(res.status).toBe(200),
    );
    const otp = await waitForPasswordResetOtp(ctx, email);

    const verifyResponse = await verifyPasswordResetOtp(ctx, { email, otp });
    expect(verifyResponse.status).toBe(200);
    const { resetToken } = successBody<{ resetToken: string }>(
      verifyResponse,
    ).data;

    const resetResponse = await resetPassword(ctx, {
      resetToken,
      newPassword: NEW_PASSWORD,
    });
    expect(resetResponse.status).toBe(200);

    expect((await login(ctx, email, NEW_PASSWORD)).status).toBe(200);
    expect((await login(ctx, email, OLD_PASSWORD)).status).not.toBe(200);

    // sessions from before the reset no longer authenticate
    expect((await logout(ctx, oldSessionCookie)).status).toBe(401);
  });

  it('returns 200 but sends nothing for an unknown email', async () => {
    const response = await forgotPassword(ctx, 'nobody-e2e@example.com');

    expect(response.status).toBe(200);
    expect(ctx.sentEmails).not.toHaveBeenCalled();
  });

  it('returns 200 but sends nothing for a suspended user', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id, email } = await createStaffUser(ctx, businessId, 'Standard');
    await setUserStatus(ctx, id, 'suspended', 'e2e');

    const response = await forgotPassword(ctx, email);

    expect(response.status).toBe(200);
    expect(ctx.sentEmails).not.toHaveBeenCalled();
  });

  it('returns 422 for a wrong OTP and 429 once attempts are used up', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { email } = await createStaffUser(ctx, businessId, 'Standard');
    await forgotPassword(ctx, email).then((res) =>
      expect(res.status).toBe(200),
    );
    const otp = await waitForPasswordResetOtp(ctx, email);
    const wrongOtp = otp === '000000' ? '111111' : '000000';

    for (let i = 0; i < 4; i++) {
      const res = await verifyPasswordResetOtp(ctx, { email, otp: wrongOtp });
      expect(res.status).toBe(422);
    }
    const lockedOut = await verifyPasswordResetOtp(ctx, {
      email,
      otp: wrongOtp,
    });
    expect(lockedOut.status).toBe(429);

    // the real code no longer works either — a new one must be requested
    const afterLockout = await verifyPasswordResetOtp(ctx, { email, otp });
    expect(afterLockout.status).toBe(422);
  });

  it('returns 401 when a reset token is reused', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { email } = await createStaffUser(ctx, businessId, 'Standard');
    await forgotPassword(ctx, email);
    const otp = await waitForPasswordResetOtp(ctx, email);
    const { resetToken } = successBody<{ resetToken: string }>(
      await verifyPasswordResetOtp(ctx, { email, otp }),
    ).data;

    await resetPassword(ctx, { resetToken, newPassword: NEW_PASSWORD }).then(
      (res) => expect(res.status).toBe(200),
    );
    const reuse = await resetPassword(ctx, {
      resetToken,
      newPassword: 'AnotherPassword123!',
    });

    expect(reuse.status).toBe(401);
  });

  it('returns 401 for a garbage reset token', async () => {
    const response = await resetPassword(ctx, {
      resetToken: 'not-a-real-token',
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(401);
  });
});
