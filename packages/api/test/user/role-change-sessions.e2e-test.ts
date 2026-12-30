import request from 'supertest';
import { SESSION_ENDPOINTS, USER_ENDPOINTS } from '@pikslots/shared';
import type { SessionResponse } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  login,
  extractSessionCookie,
} from './support/user-fixtures';

const PASSWORD = 'CorrectHorse123!';

describe(`PATCH ${USER_ENDPOINTS.UPDATE_PROFILE}: sessions after a role change`, () => {
  const ctx = setupUserTestContext();

  const getMe = (cookie: string) =>
    request(ctx.app.getHttpServer())
      .get(SESSION_ENDPOINTS.ME)
      .set('Cookie', cookie);

  const updateProfile = (
    cookie: string,
    body: {
      userId: string;
      firstName: string;
      lastName: string;
      email: string;
      role?: string;
    },
  ) =>
    request(ctx.app.getHttpServer())
      .patch(USER_ENDPOINTS.UPDATE_PROFILE)
      .set('Cookie', cookie)
      .send(body);

  async function signIn(
    businessId: string,
    role: Parameters<typeof createStaffUser>[2],
  ) {
    const user = await createStaffUser(ctx, businessId, role, {
      password: PASSWORD,
    });
    const cookie = extractSessionCookie(
      await login(ctx, user.username, PASSWORD),
    );
    return { ...user, cookie };
  }

  async function sessionRowCount(userId: string): Promise<number> {
    const rows = await ctx.db
      .selectFrom('sessions')
      .select('id')
      .where('user_id', '=', userId)
      .execute();
    return rows.length;
  }

  it('ends every session of a demoted member, who then signs in with the new role', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const owner = await signIn(businessId, 'Business Owner');
    const member = await signIn(businessId, 'Enhanced');
    const secondCookie = extractSessionCookie(
      await login(ctx, member.username, PASSWORD),
    );
    expect(
      successBody<SessionResponse>(await getMe(member.cookie)).data.role,
    ).toBe('Enhanced');

    const response = await updateProfile(owner.cookie, {
      userId: member.id,
      firstName: 'E2E',
      lastName: 'Member',
      email: member.email,
      role: 'Standard',
    });

    expect(response.status).toBe(200);
    expect((await getMe(member.cookie)).status).toBe(401);
    expect((await getMe(secondCookie)).status).toBe(401);
    expect(await sessionRowCount(member.id)).toBe(0);

    const freshCookie = extractSessionCookie(
      await login(ctx, member.username, PASSWORD),
    );
    expect(
      successBody<SessionResponse>(await getMe(freshCookie)).data.role,
    ).toBe('Standard');
  });

  it('leaves the session of the person who made the change alone', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const owner = await signIn(businessId, 'Business Owner');
    const member = await signIn(businessId, 'Standard');

    const response = await updateProfile(owner.cookie, {
      userId: member.id,
      firstName: 'E2E',
      lastName: 'Member',
      email: member.email,
      role: 'Enhanced',
    });

    expect(response.status).toBe(200);
    expect((await getMe(owner.cookie)).status).toBe(200);
    expect((await getMe(member.cookie)).status).toBe(401);
  });

  it('keeps the sessions when the profile changes but the role does not', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const owner = await signIn(businessId, 'Business Owner');
    const member = await signIn(businessId, 'Enhanced');

    const response = await updateProfile(owner.cookie, {
      userId: member.id,
      firstName: 'Renamed',
      lastName: 'Member',
      email: member.email,
      role: 'Enhanced',
    });

    expect(response.status).toBe(200);
    expect((await getMe(member.cookie)).status).toBe(200);
    expect(await sessionRowCount(member.id)).toBe(1);
  });

  it('keeps the sessions when the role change is refused', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const admin = await signIn(businessId, 'Admin');
    const owner = await signIn(businessId, 'Business Owner');

    const response = await updateProfile(admin.cookie, {
      userId: owner.id,
      firstName: 'E2E',
      lastName: 'Owner',
      email: owner.email,
      role: 'Standard',
    });

    expect(response.status).toBe(401);
    expect((await getMe(owner.cookie)).status).toBe(200);
  });
});
