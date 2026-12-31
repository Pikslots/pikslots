import request from 'supertest';
import { USER_ENDPOINTS } from '@pikslots/shared';

import { authHeader } from '../common/auth';
import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  getUserProfile,
  tokenForRole,
} from './support/user-fixtures';

describe(`PATCH ${USER_ENDPOINTS.UPDATE_APPOINTMENT_REMINDERS}`, () => {
  const ctx = setupUserTestContext();

  async function member() {
    const { id: businessId } = await createBusiness(ctx);
    const { id } = await createStaffUser(ctx, businessId, 'Standard');
    return tokenForRole(ctx, 'Standard', businessId, id);
  }

  const update = (token: string, body: Record<string, unknown>) =>
    request(ctx.app.getHttpServer())
      .patch(USER_ENDPOINTS.UPDATE_APPOINTMENT_REMINDERS)
      .set(authHeader(token))
      .send(body);

  it("saves the caller's own reminder time and sound", async () => {
    const token = await member();
    const reminders = {
      reminderEnabled: true,
      reminderMinutesBefore: 30,
      reminderSoundType: 'whistle',
    };

    const response = await update(token, reminders);

    expect(response.status).toBe(200);
    expect(successBody(response).data).toEqual(reminders);
    const profile = await getUserProfile(ctx, token);
    expect(
      successBody<Record<string, unknown>>(profile).data.appointmentReminders,
    ).toEqual(reminders);
  });

  it('refuses a time that is not one of the choices', async () => {
    const response = await update(await member(), {
      reminderEnabled: true,
      reminderMinutesBefore: 7,
      reminderSoundType: 'chime',
    });

    expect(response.status).toBe(400);
  });

  it('returns 401 when no auth token is provided', async () => {
    await request(ctx.app.getHttpServer())
      .patch(USER_ENDPOINTS.UPDATE_APPOINTMENT_REMINDERS)
      .send({})
      .expect(401);
  });
});
