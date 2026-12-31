import { CLASS_SESSION_ENDPOINTS } from '@pikslots/shared';
import type {
  ClassSessionResponse,
  FindClassSessionByIdResponse,
} from '@pikslots/shared';
import { successBody } from '../common/http-envelope';
import {
  createClassSession,
  createClassSessionWorld,
  findClassSessionById,
  findClassSessionsByBusiness,
  findClassSessionsByCustomer,
  setupClassSessionTestContext,
  tokenAs,
  type ClassSessionWorld,
} from './support/class-session-fixtures';

describe(`GET ${CLASS_SESSION_ENDPOINTS.FIND_ALL_BY_BUSINESS} and friends`, () => {
  const ctx = setupClassSessionTestContext();
  let world: ClassSessionWorld;
  let providerSessionId: string;
  let adminSessionId: string;

  const WEEK = {
    startDateTime: '2026-12-14T00:00:00.000Z',
    endDateTime: '2026-12-21T00:00:00.000Z',
  };

  beforeAll(async () => {
    world = await createClassSessionWorld(ctx);
    providerSessionId = await createClassSession(ctx, world, {
      startTime: '2026-12-16T15:00:00.000Z',
      endTime: '2026-12-16T16:00:00.000Z',
      customerIds: [world.customerIds[0], world.customerIds[1]],
    });
    adminSessionId = await createClassSession(ctx, world, {
      userId: world.otherStaffId,
      startTime: '2026-12-17T09:00:00.000Z',
      endTime: '2026-12-17T10:00:00.000Z',
      customerIds: [world.customerIds[1]],
    });
    // outside the week
    await createClassSession(ctx, world, {
      startTime: '2026-12-28T09:00:00.000Z',
      endTime: '2026-12-28T10:00:00.000Z',
      customerIds: [world.customerIds[0]],
    });
  });

  const adminToken = () =>
    tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId);

  it('lists sessions in range with guest counts, oldest first', async () => {
    const response = await findClassSessionsByBusiness(
      ctx,
      world.businessId,
      WEEK,
      await adminToken(),
    );

    expect(response.status).toBe(200);
    const sessions = successBody<ClassSessionResponse[]>(response).data;
    expect(sessions.map((s) => s.id)).toEqual([
      providerSessionId,
      adminSessionId,
    ]);
    expect(sessions[0]).toMatchObject({ guestCount: 2, seats: 2 });
  });

  it('gives a Standard user their own sessions and refuses the whole business', async () => {
    const token = await tokenAs(
      ctx,
      'Standard',
      world.businessId,
      world.providerId,
    );

    const own = await findClassSessionsByBusiness(
      ctx,
      world.businessId,
      { ...WEEK, userId: world.providerId },
      token,
    );
    const all = await findClassSessionsByBusiness(
      ctx,
      world.businessId,
      WEEK,
      token,
    );

    expect(
      successBody<ClassSessionResponse[]>(own).data.map((s) => s.id),
    ).toEqual([providerSessionId]);
    expect(all.status).toBe(403);
  });

  it('returns a session with its guests', async () => {
    const response = await findClassSessionById(
      ctx,
      providerSessionId,
      await adminToken(),
    );

    expect(response.status).toBe(200);
    const body = successBody<FindClassSessionByIdResponse>(response).data;
    expect(body.guests.map((g) => g.customerId).sort()).toEqual(
      [world.customerIds[0], world.customerIds[1]].sort(),
    );
    expect(body.guests[0].firstName.length).toBeGreaterThan(0);
  });

  it("lists a customer's sessions", async () => {
    const response = await findClassSessionsByCustomer(
      ctx,
      world.businessId,
      world.customerIds[1],
      await adminToken(),
    );

    expect(response.status).toBe(200);
    expect(
      successBody<ClassSessionResponse[]>(response).data.map((s) => s.id),
    ).toEqual([providerSessionId, adminSessionId]);
  });

  it('refuses callers from another business', async () => {
    const response = await findClassSessionById(
      ctx,
      providerSessionId,
      await tokenAs(ctx, 'Admin', 'a-different-business'),
    );

    expect(response.status).toBe(403);
  });
});
