import request from 'supertest';
import { SESSION_ENDPOINTS } from '@pikslots/shared';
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

describe('Sessions: listing, reading and ending', () => {
  const ctx = setupUserTestContext();

  const getMe = (cookie: string) =>
    request(ctx.app.getHttpServer())
      .get(SESSION_ENDPOINTS.ME)
      .set('Cookie', cookie);

  const listSessions = (cookie: string, userId: string) =>
    request(ctx.app.getHttpServer())
      .get(SESSION_ENDPOINTS.FIND_BY_USER.replace(':userId', userId))
      .set('Cookie', cookie);

  const getSession = (cookie: string, sessionId: string) =>
    request(ctx.app.getHttpServer())
      .get(SESSION_ENDPOINTS.FIND.replace(':id', sessionId))
      .set('Cookie', cookie);

  const deleteSession = (cookie: string, sessionId: string) =>
    request(ctx.app.getHttpServer())
      .delete(SESSION_ENDPOINTS.DELETE.replace(':id', sessionId))
      .set('Cookie', cookie);

  async function signIn(
    businessId: string,
    role: Parameters<typeof createStaffUser>[2],
  ): Promise<{ userId: string; username: string; cookie: string }> {
    const { id: userId, username } = await createStaffUser(
      ctx,
      businessId,
      role,
      { password: PASSWORD },
    );
    const cookie = extractSessionCookie(await login(ctx, username, PASSWORD));
    return { userId, username, cookie };
  }

  it('does not let a listed session id be used as the cookie', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const owner = await signIn(businessId, 'Business Owner');
    const admin = await signIn(businessId, 'Admin');

    const response = await listSessions(owner.cookie, admin.userId);

    expect(response.status).toBe(200);
    const sessions = successBody<SessionResponse[]>(response).data;
    expect(sessions).toHaveLength(1);
    expect(admin.cookie).not.toBe(`jid=${sessions[0].id}`);
    expect(JSON.stringify(sessions)).not.toContain(
      admin.cookie.replace('jid=', ''),
    );
    expect(Object.keys(sessions[0])).not.toContain('tokenHash');

    expect((await getMe(`jid=${sessions[0].id}`)).status).toBe(401);
    expect((await getMe(admin.cookie)).status).toBe(200);
  });

  it.each(['Platform Owner', 'Business Owner', 'Admin'] as const)(
    'refuses an Admin the sessions of a %s of the same business',
    async (targetRole) => {
      const { id: businessId } = await createBusiness(ctx);
      const target = await signIn(businessId, targetRole);
      const admin = await signIn(businessId, 'Admin');
      const targetSessionId = successBody<SessionResponse>(
        await getMe(target.cookie),
      ).data.id;

      expect((await listSessions(admin.cookie, target.userId)).status).toBe(
        401,
      );
      expect((await getSession(admin.cookie, targetSessionId)).status).toBe(
        401,
      );
      expect((await deleteSession(admin.cookie, targetSessionId)).status).toBe(
        401,
      );
      expect((await getMe(target.cookie)).status).toBe(200);
    },
  );

  it('refuses the sessions of a user of another business', async () => {
    const { id: businessA } = await createBusiness(ctx);
    const { id: businessB } = await createBusiness(ctx);
    const ownerA = await signIn(businessA, 'Business Owner');
    const standardB = await signIn(businessB, 'Standard');
    const targetSessionId = successBody<SessionResponse>(
      await getMe(standardB.cookie),
    ).data.id;

    expect((await listSessions(ownerA.cookie, standardB.userId)).status).toBe(
      401,
    );
    expect((await getSession(ownerA.cookie, targetSessionId)).status).toBe(401);
    expect((await deleteSession(ownerA.cookie, targetSessionId)).status).toBe(
      401,
    );
    expect((await getMe(standardB.cookie)).status).toBe(200);
  });

  it('lets an Admin end the session of a Standard user of the same business', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const admin = await signIn(businessId, 'Admin');
    const standard = await signIn(businessId, 'Standard');

    const list = await listSessions(admin.cookie, standard.userId);
    expect(list.status).toBe(200);
    const [session] = successBody<SessionResponse[]>(list).data;
    expect(session.isCurrent).toBe(false);

    expect((await deleteSession(admin.cookie, session.id)).status).toBe(200);
    expect((await getMe(standard.cookie)).status).toBe(401);
  });

  it('lets a Standard user see their own sessions and end another of them', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const first = await signIn(businessId, 'Standard');
    const secondCookie = extractSessionCookie(
      await login(ctx, first.username, PASSWORD),
    );

    const list = await listSessions(first.cookie, first.userId);

    expect(list.status).toBe(200);
    const sessions = successBody<SessionResponse[]>(list).data;
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((session) => session.isCurrent)).toHaveLength(1);

    const other = sessions.find((session) => !session.isCurrent)!;
    expect((await getSession(first.cookie, other.id)).status).toBe(200);
    expect((await deleteSession(first.cookie, other.id)).status).toBe(200);

    expect((await getMe(secondCookie)).status).toBe(401);
    expect((await getMe(first.cookie)).status).toBe(200);
  });
});
