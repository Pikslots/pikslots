import { CLASS_SESSION_ENDPOINTS } from '@pikslots/shared';
import { deleteClass } from '../class/support/class-fixtures';
import {
  createClassSession,
  createClassSessionWorld,
  deleteClassSession,
  editClassSession,
  editPayload,
  findClassSessionById,
  guestIdsInDb,
  setupClassSessionTestContext,
  tokenAs,
  type ClassSessionWorld,
} from './support/class-session-fixtures';

describe(`PATCH/DELETE ${CLASS_SESSION_ENDPOINTS.EDIT}`, () => {
  const ctx = setupClassSessionTestContext();
  let world: ClassSessionWorld;

  beforeAll(async () => {
    world = await createClassSessionWorld(ctx);
  });

  const adminToken = () =>
    tokenAs(ctx, 'Admin', world.businessId, world.otherStaffId);

  it('moves the session, raises seats and replaces the guest list', async () => {
    const id = await createClassSession(ctx, world);

    const response = await editClassSession(
      ctx,
      id,
      editPayload(world, {
        startTime: '2026-12-16T16:15:00.000Z',
        endTime: '2026-12-16T17:15:00.000Z',
        seats: 3,
        customerIds: [world.customerIds[1], world.customerIds[2]],
        notes: null,
      }),
      await adminToken(),
    );

    expect(response.status).toBe(200);
    const row = await ctx.db
      .selectFrom('class_sessions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row.start_time.toISOString()).toBe('2026-12-16T16:15:00.000Z');
    expect(row.seats).toBe(3);
    expect(row.notes).toBeNull();
    expect(await guestIdsInDb(ctx, id)).toEqual(
      [world.customerIds[1], world.customerIds[2]].sort(),
    );
  });

  it('can remove every guest', async () => {
    const id = await createClassSession(ctx, world);

    const response = await editClassSession(
      ctx,
      id,
      editPayload(world, { customerIds: [] }),
      await adminToken(),
    );

    expect(response.status).toBe(200);
    expect(await guestIdsInDb(ctx, id)).toEqual([]);
  });

  it('returns 409 when seats drop below the guest count and changes nothing', async () => {
    const id = await createClassSession(ctx, world);

    const response = await editClassSession(
      ctx,
      id,
      editPayload(world, { seats: 1 }),
      await adminToken(),
    );

    expect(response.status).toBe(409);
    const row = await ctx.db
      .selectFrom('class_sessions')
      .select('seats')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row.seats).toBe(2);
  });

  it('stops a Standard user handing their session to someone else', async () => {
    const id = await createClassSession(ctx, world);

    const response = await editClassSession(
      ctx,
      id,
      editPayload(world, { userId: world.otherStaffId }),
      await tokenAs(ctx, 'Standard', world.businessId, world.providerId),
    );

    expect(response.status).toBe(403);
  });

  it('soft deletes as an Admin, after which the session is gone', async () => {
    const id = await createClassSession(ctx, world);

    const deleted = await deleteClassSession(ctx, id, await adminToken());
    const after = await findClassSessionById(ctx, id, await adminToken());

    expect(deleted.status).toBe(200);
    expect(after.status).toBe(404);
    const row = await ctx.db
      .selectFrom('class_sessions')
      .select(['is_deleted', 'deleted_by'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row.is_deleted).toBe(true);
    expect(row.deleted_by).toBe(world.otherStaffId);
    // guests are kept on a soft-deleted session for history
    expect((await guestIdsInDb(ctx, id)).length).toBe(2);
  });

  it('stops a Standard user deleting, even their own session', async () => {
    const id = await createClassSession(ctx, world);

    const response = await deleteClassSession(
      ctx,
      id,
      await tokenAs(ctx, 'Standard', world.businessId, world.providerId),
    );

    expect(response.status).toBe(403);
  });

  it('refuses to delete a class until its upcoming session with guests is deleted', async () => {
    const own = await createClassSessionWorld(ctx);
    const startTime = new Date(Date.now() + 7 * 24 * 60 * 60_000);
    const id = await createClassSession(ctx, own, {
      startTime: startTime.toISOString(),
      endTime: new Date(startTime.getTime() + 60 * 60_000).toISOString(),
    });

    const refused = await deleteClass(
      ctx,
      own.classId,
      'Admin',
      own.businessId,
    );

    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      kind: 'has_upcoming_bookings',
      upcomingBookings: 0,
      upcomingClassSessions: 1, // one session, though it has two guests
    });

    await deleteClassSession(
      ctx,
      id,
      await tokenAs(ctx, 'Admin', own.businessId, own.otherStaffId),
    );
    const deleted = await deleteClass(
      ctx,
      own.classId,
      'Admin',
      own.businessId,
    );
    expect(deleted.status).toBe(200);
  });

  it('frees the time of a cancelled session, and lets its class be deleted', async () => {
    const own = await createClassSessionWorld(ctx);
    const start = new Date(Date.now() + 7 * 24 * 60 * 60_000);
    const times = {
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 60 * 60_000).toISOString(),
    };
    const token = await tokenAs(ctx, 'Admin', own.businessId, own.otherStaffId);
    const id = await createClassSession(ctx, own, times);

    const cancelled = await editClassSession(
      ctx,
      id,
      editPayload(own, { ...times, label: 'Cancelled' }),
      token,
    );
    expect(cancelled.status).toBe(200);
    expect((await guestIdsInDb(ctx, id)).length).toBe(2); // kept for history

    // the same provider at the same time: refused unless the first is cancelled
    const second = await createClassSession(ctx, own, {
      ...times,
      customerIds: [],
    });
    const reactivated = await editClassSession(
      ctx,
      id,
      editPayload(own, { ...times, label: 'Confirmed' }),
      token,
    );
    expect(reactivated.status).toBe(409);

    await deleteClassSession(ctx, second, token);
    const deleted = await deleteClass(
      ctx,
      own.classId,
      'Admin',
      own.businessId,
    );
    expect(deleted.status).toBe(200);
  });

  it.each([
    ['upcoming session without guests', 7, false],
    ['past session with guests', -7, true],
  ])('deletes a class with only an %s', async (_name, days, withGuests) => {
    const own = await createClassSessionWorld(ctx);
    const startTime = new Date(Date.now() + days * 24 * 60 * 60_000);
    await createClassSession(ctx, own, {
      startTime: startTime.toISOString(),
      endTime: new Date(startTime.getTime() + 60 * 60_000).toISOString(),
      customerIds: withGuests ? own.customerIds.slice(0, 1) : [],
    });

    const response = await deleteClass(
      ctx,
      own.classId,
      'Admin',
      own.businessId,
    );

    expect(response.status).toBe(200);
  });

  it('keeps sessions when their class is deleted', async () => {
    const id = await createClassSession(ctx, world);

    await ctx.db
      .deleteFrom('classes')
      .where('id', '=', world.classId)
      .execute();

    const row = await ctx.db
      .selectFrom('class_sessions')
      .select(['class_id', 'title'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row.class_id).toBeNull();
    expect(row.title.length).toBeGreaterThan(0);
  });
});
