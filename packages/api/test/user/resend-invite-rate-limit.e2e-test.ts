import { successBody, errorBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  inviteUser,
  inviteUserPayload,
  resendInvite,
  tokenForRole,
} from './support/user-fixtures';
import { RateLimitSettings } from '../../src/shared/rate-limit/rate.limit.settings';

/**
 * The limit on resending one user's invite, counted in real Redis. The suite
 * runs with limits off (see load-test-env.ts), so this file switches them on
 * for itself.
 */
describe('Rate limit on resending an invite', () => {
  const ctx = setupUserTestContext();

  let ownerToken: string;
  let standardToken: string;
  let businessId: string;

  const emailsTo = (to: string) =>
    ctx.sentEmails.mock.calls.filter(
      ([email]) => (email as { to: string }).to === to,
    ).length;

  async function invite(): Promise<{ userId: string; email: string }> {
    const payload = inviteUserPayload({ businessId });
    const invited = await inviteUser(ctx, payload, ownerToken);
    expect(invited.status).toBe(201);
    return {
      userId: successBody<{ id: string }>(invited).data.id,
      email: payload.email,
    };
  }

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
    ownerToken = await tokenForRole(
      ctx,
      'Business Owner',
      businessId,
      business.ownerId,
    );
    standardToken = await tokenForRole(ctx, 'Standard', businessId);
    ctx.app.get(RateLimitSettings).enabled = true;
  });

  afterAll(() => {
    ctx.app.get(RateLimitSettings).enabled = false;
  });

  it('answers 429 and sends no email for a second resend within a minute', async () => {
    const { userId, email } = await invite();

    const first = await resendInvite(ctx, userId, ownerToken);
    expect(first.status).toBe(200);
    const sent = emailsTo(email);

    const second = await resendInvite(ctx, userId, ownerToken);

    expect(second.status).toBe(429);
    expect(errorBody(second).message).toBe(
      'Too many attempts. Try again later.',
    );
    expect(emailsTo(email)).toBe(sent);
  });

  it('counts each invited user on their own', async () => {
    const one = await invite();
    const other = await invite();

    expect((await resendInvite(ctx, one.userId, ownerToken)).status).toBe(200);
    expect((await resendInvite(ctx, other.userId, ownerToken)).status).toBe(
      200,
    );
  });

  it("leaves the invitee's limit alone when the caller may not resend", async () => {
    const { userId } = await invite();

    expect((await resendInvite(ctx, userId, standardToken)).status).toBe(403);
    expect((await resendInvite(ctx, userId, ownerToken)).status).toBe(200);
  });
});
