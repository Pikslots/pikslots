import {
  createClassSessionWorld,
  registerClassSession,
  registerPayload,
  setupClassSessionTestContext,
  tokenAs,
  type ClassSessionWorld,
} from '../class-session/support/class-session-fixtures';
import {
  createBooking,
  createServiceForBusiness,
  createStaffUser,
  editBooking,
  editBookingPayload,
  registerBooking,
  registerBookingPayload,
} from './support/booking-fixtures';

const HOUR_MS = 60 * 60_000;

/**
 * Staff writing to one team member's calendar at the same moment, against
 * real Postgres. Checking the time is free and saving are one step, so only
 * one of the writes may land.
 */
describe('Writes to one team member’s calendar at once', () => {
  const ctx = setupClassSessionTestContext();

  let world: ClassSessionWorld;
  let adminToken: string;
  let serviceId: string;
  let day = 0;

  /** A one-hour slot on a day no other test in this file uses. */
  function freeSlot() {
    const start = new Date(Date.UTC(2028, 2, 1 + day++, 10));
    return {
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + HOUR_MS).toISOString(),
    };
  }

  const bookingPayload = (
    userId: string,
    slot: { startTime: string; endTime: string },
    customerId = world.customerIds[0],
  ) =>
    registerBookingPayload(world.businessId, serviceId, userId, customerId, {
      bookingStartTime: slot.startTime,
      bookingEndTime: slot.endTime,
    });

  async function activeBookings(
    userId: string,
    slot: { startTime: string },
  ): Promise<number> {
    const rows = await ctx.db
      .selectFrom('bookings')
      .select('id')
      .where('user_id', '=', userId)
      .where('booking_start_time', '=', new Date(slot.startTime))
      .where('is_deleted', '=', false)
      .execute();
    return rows.length;
  }

  beforeAll(async () => {
    world = await createClassSessionWorld(ctx);
    adminToken = await tokenAs(ctx, 'Admin', world.businessId);
    serviceId = await createServiceForBusiness(ctx, world.businessId);
  });

  it('saves one of several dashboard bookings for the same time', async () => {
    const slot = freeSlot();

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        registerBooking(
          ctx,
          bookingPayload(world.providerId, slot, world.customerIds[i % 3]),
          adminToken,
        ),
      ),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, ...Array<number>(7).fill(409)]);
    expect(await activeBookings(world.providerId, slot)).toBe(1);
  });

  it('moves one of two bookings that are dragged to the same time', async () => {
    const target = freeSlot();
    const payloads = [
      bookingPayload(world.providerId, freeSlot()),
      bookingPayload(world.providerId, freeSlot()),
    ];
    const bookings = await Promise.all(
      payloads.map((payload) => createBooking(ctx, payload, adminToken)),
    );

    const responses = await Promise.all(
      bookings.map((booking, i) =>
        editBooking(
          ctx,
          booking.id,
          editBookingPayload(payloads[i], {
            bookingStartTime: target.startTime,
            bookingEndTime: target.endTime,
          }),
          adminToken,
        ),
      ),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(await activeBookings(world.providerId, target)).toBe(1);
  });

  it('saves either the booking or the class session when both ask for the same time', async () => {
    const slot = freeSlot();

    const [booking, session] = await Promise.all([
      registerBooking(ctx, bookingPayload(world.providerId, slot), adminToken),
      registerClassSession(ctx, registerPayload(world, slot), adminToken),
    ]);

    const statuses = [booking.status, session.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('still lets two team members be booked for the same time', async () => {
    const slot = freeSlot();
    const { id: otherId } = await createStaffUser(
      ctx,
      world.businessId,
      'Standard',
    );

    const responses = await Promise.all([
      registerBooking(ctx, bookingPayload(world.providerId, slot), adminToken),
      registerBooking(ctx, bookingPayload(otherId, slot), adminToken),
    ]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
  });
});
