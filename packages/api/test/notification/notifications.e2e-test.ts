import request from 'supertest';
import { sql } from 'kysely';
import { v7 as uuidv7 } from 'uuid';
import { NOTIFICATION_ENDPOINTS } from '@pikslots/shared';
import type { FindNotificationsResponse } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from '../user/support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  login,
  extractSessionCookie,
} from '../user/support/user-fixtures';

const PASSWORD = 'CorrectHorse123!';

describe('Notifications: whose notifications a user sees', () => {
  const ctx = setupUserTestContext();

  /** Inserts a notification. `userId` null makes it one for the whole business. */
  async function insertNotification(
    businessId: string,
    userId: string | null,
    title: string,
  ): Promise<string> {
    const id = uuidv7();
    await ctx.db
      .insertInto('notifications')
      .values({
        id,
        user_id: userId,
        business_id: businessId, // rows are removed with the business in afterAll
        kind: 'booking',
        icon_class_name: 'text-primary',
        title,
        message: title,
        body: sql`'[]'::jsonb`,
        href: null,
        is_read: false,
        read_at: null,
        created_at: new Date(),
      })
      .execute();
    return id;
  }

  async function signIn(
    businessId: string,
    role: Parameters<typeof createStaffUser>[2],
  ): Promise<{ userId: string; cookie: string }> {
    const { id: userId, email } = await createStaffUser(ctx, businessId, role, {
      password: PASSWORD,
    });
    const cookie = extractSessionCookie(await login(ctx, email, PASSWORD));
    return { userId, cookie };
  }

  /** A business with an owner and a team member, one notification each and one for the whole business. */
  async function setUp() {
    const { id: businessId } = await createBusiness(ctx);
    const owner = await signIn(businessId, 'Business Owner');
    const member = await signIn(businessId, 'Standard');
    const ids = {
      forOwner: await insertNotification(businessId, owner.userId, 'For owner'),
      forMember: await insertNotification(
        businessId,
        member.userId,
        'For member',
      ),
      forBusiness: await insertNotification(businessId, null, 'For business'),
    };
    return { owner, member, ids };
  }

  const listIds = async (cookie: string) => {
    const response = await request(ctx.app.getHttpServer())
      .get(NOTIFICATION_ENDPOINTS.FIND_ALL)
      .set('Cookie', cookie);
    expect(response.status).toBe(200);
    return successBody<FindNotificationsResponse>(response)
      .data.map((notification) => notification.id)
      .sort();
  };

  it("leaves a team member's notifications out of the owner's list", async () => {
    const { owner, ids } = await setUp();

    expect(await listIds(owner.cookie)).toEqual(
      [ids.forOwner, ids.forBusiness].sort(),
    );
  });

  it('shows a Standard user only the notifications addressed to them', async () => {
    const { member, ids } = await setUp();

    expect(await listIds(member.cookie)).toEqual([ids.forMember]);
  });

  it("does not mark a team member's notifications as read when the owner marks all as read", async () => {
    const { owner, ids } = await setUp();

    const response = await request(ctx.app.getHttpServer())
      .patch(NOTIFICATION_ENDPOINTS.MARK_ALL_AS_READ)
      .set('Cookie', owner.cookie);
    expect(response.status).toBe(200);

    const rows = await ctx.db
      .selectFrom('notifications')
      .select(['id', 'is_read'])
      .where('id', 'in', Object.values(ids))
      .execute();
    const isRead = (id: string) => rows.find((row) => row.id === id)?.is_read;

    expect(isRead(ids.forOwner)).toBe(true);
    expect(isRead(ids.forBusiness)).toBe(true);
    expect(isRead(ids.forMember)).toBe(false);
  });
});
