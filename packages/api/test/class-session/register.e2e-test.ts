import { CLASS_SESSION_ENDPOINTS } from '@pikslots/shared';
import { errorBody } from '../common/http-envelope';
import {
  createClassSession,
  createClassSessionWorld,
  guestIdsInDb,
  registerClassSession,
  registerPayload,
  setupClassSessionTestContext,
  tokenAs,
  type ClassSessionWorld,
} from './support/class-session-fixtures';

describe(`POST ${CLASS_SESSION_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupClassSessionTestContext();
  let world: ClassSessionWorld;

  beforeAll(async () => {
    world = await createClassSessionWorld(ctx);
  });

  it('persists the session and its guests, copying title and colour from the class', async () => {
    const id = await createClassSession(ctx, world, {
      cost: 999,
      seats: 3,
      startTime: '2026-12-15T15:00:00.000Z',
      endTime: '2026-12-15T16:00:00.000Z',
    });

    const row = await ctx.db
      .selectFrom('class_sessions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const cls = await ctx.db
      .selectFrom('classes')
      .select(['title', 'color_code'])
      .where('id', '=', world.classId)
      .executeTakeFirstOrThrow();

    expect(row.title).toBe(cls.title);
    expect(row.color_code).toBe(cls.color_code);
    expect(row.cost).toBe(999);
    expect(row.seats).toBe(3);
    expect(row.user_id).toBe(world.providerId);
    expect(row.session_ref).toMatch(/^CS[0-9A-Z]{7}$/);
    expect(row.start_time.toISOString()).toBe('2026-12-15T15:00:00.000Z');
    expect(await guestIdsInDb(ctx, id)).toEqual(
      world.customerIds.slice(0, 2).sort(),
    );
  });

  it('refuses a session that overlaps another session of the same provider', async () => {
    await createClassSession(ctx, world, {
      startTime: '2026-12-17T10:00:00.000Z',
      endTime: '2026-12-17T11:00:00.000Z',
      customerIds: [world.customerIds[0]],
    });
    const token = await tokenAs(
      ctx,
      'Admin',
      world.businessId,
      world.otherStaffId,
    );
    const overlapping = {
      startTime: '2026-12-17T10:30:00.000Z',
      endTime: '2026-12-17T11:30:00.000Z',
      customerIds: [world.customerIds[0]],
    };

    const sameProvider = await registerClassSession(
      ctx,
      registerPayload(world, overlapping),
      token,
    );
    expect(sameProvider.status).toBe(409);

    // someone else can run a session at that time
    const otherProvider = await registerClassSession(
      ctx,
      registerPayload(world, { ...overlapping, userId: world.otherStaffId }),
      token,
    );
    expect(otherProvider.status).toBe(201);
  });

  it('returns 400 when the duration does not match the start and end', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world, {
        startTime: '2026-12-21T10:00:00.000Z',
        endTime: '2026-12-21T11:00:00.000Z',
        durationInMins: 5,
      }),
      await tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId),
    );

    expect(response.status).toBe(400);
  });

  it('returns 409 seats_exceeded with counts when guests outnumber seats', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world, { seats: 2, customerIds: world.customerIds }),
      await tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId),
    );

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      kind: 'seats_exceeded',
      details: { guests: 3, seats: 2 },
    });
  });

  it('returns 404 for a guest from another business', async () => {
    const other = await createClassSessionWorld(ctx);

    const response = await registerClassSession(
      ctx,
      registerPayload(world, { customerIds: [other.customerIds[0]] }),
      await tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId),
    );

    expect(response.status).toBe(404);
    expect(errorBody(response).message).toMatch(/guest/i);
  });

  it('returns 400 when end is not after start', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world, { endTime: '2026-12-16T15:00:00.000Z' }),
      await tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId),
    );

    expect(response.status).toBe(400);
  });

  it('lets a Standard user create a session they run', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world),
      await tokenAs(ctx, 'Standard', world.businessId, world.providerId),
    );

    expect(response.status).toBe(201);
  });

  it('stops a Standard user creating a session run by someone else', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world, { userId: world.otherStaffId }),
      await tokenAs(ctx, 'Standard', world.businessId, world.providerId),
    );

    expect(response.status).toBe(403);
  });

  it('stops a Business Owner of another business', async () => {
    const response = await registerClassSession(
      ctx,
      registerPayload(world),
      await tokenAs(ctx, 'Business Owner', 'a-different-business'),
    );

    expect(response.status).toBe(403);
  });
});
