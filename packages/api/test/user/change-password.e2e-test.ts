import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { SESSION_ENDPOINTS, USER_ENDPOINTS } from '@pikslots/shared';

import { errorBody } from '../common/http-envelope';
import { waitFor } from '../common/wait-for';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  extractSessionCookie,
  login,
} from './support/user-fixtures';
import type { Env } from '../../src/shared/config/env';
import { RateLimitSettings } from '../../src/shared/rate-limit/rate.limit.settings';

const OLD_PASSWORD = 'OldPassword123!';
const NEW_PASSWORD = 'NewPassword123!';

describe(`POST ${USER_ENDPOINTS.CHANGE_PASSWORD}`, () => {
  const ctx = setupUserTestContext();

  let businessId: string;

  beforeAll(async () => {
    businessId = (await createBusiness(ctx)).id;
  });

  const signIn = async (email: string) =>
    extractSessionCookie(await login(ctx, email, OLD_PASSWORD));

  const newMember = () =>
    createStaffUser(ctx, businessId, 'Standard', { password: OLD_PASSWORD });

  const getMe = (cookie: string) =>
    request(ctx.app.getHttpServer())
      .get(SESSION_ENDPOINTS.ME)
      .set('Cookie', cookie);

  /** The "password changed" emails sent to an address. */
  const changedEmailsTo = (email: string) =>
    ctx.sentEmails.mock.calls
      .map(([sent]) => sent as { to: string; template: string })
      .filter((sent) => sent.to === email)
      .filter((sent) => sent.template === 'password-changed');

  const changePassword = (
    cookie: string | null,
    body: { currentPassword: string; newPassword: string },
  ) => {
    const call = request(ctx.app.getHttpServer()).post(
      USER_ENDPOINTS.CHANGE_PASSWORD,
    );
    return (cookie ? call.set('Cookie', cookie) : call).send(body);
  };

  it('lets a Standard member change their password: only the new one signs in', async () => {
    const { email } = await newMember();

    const response = await changePassword(await signIn(email), {
      currentPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(200);
    expect((await login(ctx, email, NEW_PASSWORD)).status).toBe(200);
    expect((await login(ctx, email, OLD_PASSWORD)).status).toBe(401);
  });

  it("keeps this device signed in, ends the member's others, and leaves other people alone", async () => {
    const { id, email } = await newMember();
    const { email: colleagueEmail } = await newMember();
    const thisDevice = await signIn(email);
    const otherDevice = await signIn(email);
    const colleague = await signIn(colleagueEmail);

    const response = await changePassword(thisDevice, {
      currentPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(200);
    expect((await getMe(thisDevice)).status).toBe(200);
    expect((await getMe(otherDevice)).status).toBe(401);
    expect((await getMe(colleague)).status).toBe(200);

    const rows = await ctx.db
      .selectFrom('sessions')
      .select('id')
      .where('user_id', '=', id)
      .execute();
    expect(rows).toHaveLength(1);
  });

  it('emails the member that their password was changed', async () => {
    const { email } = await newMember();

    await changePassword(await signIn(email), {
      currentPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    await waitFor(() => changedEmailsTo(email).length === 1);
    expect(changedEmailsTo(email)[0]).toMatchObject({
      subject: 'Your Pikslots password was changed',
      context: {
        email,
        changedAt: expect.stringMatching(/ (EST|EDT)$/) as string, // createBusiness puts it in New York
      },
    });
  });

  it('answers 400 to a wrong current password, and changes nothing', async () => {
    const { email } = await newMember();
    const thisDevice = await signIn(email);
    const otherDevice = await signIn(email);

    const response = await changePassword(thisDevice, {
      currentPassword: 'WrongPassword1!',
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(400);
    expect(errorBody(response).message).toBe(
      'Your current password is incorrect.',
    );
    expect((await getMe(otherDevice)).status).toBe(200);
    expect((await login(ctx, email, OLD_PASSWORD)).status).toBe(200);
    expect(changedEmailsTo(email)).toHaveLength(0);
  });

  it.each([
    ['is the current one', OLD_PASSWORD, 'must be different'],
    ['repeats a few characters', 'aaaaaaaa', 'Password is too simple'],
    ['is too short', 'Ab1!', 'longer than or equal to 8'],
  ])(
    'answers 400 when the new password %s',
    async (_case, newPassword, message) => {
      const { email } = await newMember();

      const response = await changePassword(await signIn(email), {
        currentPassword: OLD_PASSWORD,
        newPassword,
      });

      expect(response.status).toBe(400);
      expect(errorBody(response).message).toContain(message);
      expect((await login(ctx, email, OLD_PASSWORD)).status).toBe(200);
    },
  );

  it('answers 401 without a session', async () => {
    const response = await changePassword(null, {
      currentPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(401);
  });

  // The suite runs with limits off (see load-test-env.ts); this switches them on.
  describe('with rate limits on', () => {
    let cookie: string;

    beforeAll(async () => {
      const { email } = await newMember();
      cookie = await signIn(email); // before limits are on: another suite may have used up this minute's logins
      ctx.app.get(RateLimitSettings).enabled = true;
    });

    afterAll(() => {
      ctx.app.get(RateLimitSettings).enabled = false;
    });

    it('answers 429 once a caller is past the limit for the minute, even with the right password', async () => {
      const perMinute = ctx.app
        .get<ConfigService<Env, true>>(ConfigService)
        .get('RATE_LIMIT_AUTH_PER_IP_PER_MINUTE', { infer: true });

      for (let i = 0; i < perMinute; i++) {
        const guess = await changePassword(cookie, {
          currentPassword: 'WrongPassword1!',
          newPassword: NEW_PASSWORD,
        });
        expect(guess.status).toBe(400);
      }
      const refused = await changePassword(cookie, {
        currentPassword: OLD_PASSWORD,
        newPassword: NEW_PASSWORD,
      });

      expect(refused.status).toBe(429);
    });
  });
});
