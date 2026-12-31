import request from 'supertest';
import { workingHourToUTC } from '@pikslots/datetime';
import {
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
  USER_ENDPOINTS,
} from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { successBody } from '../common/http-envelope';
import {
  createClassSession,
  createClassSessionWorld,
  setupClassSessionTestContext,
  tokenAs,
  type ClassSessionWorld,
} from '../class-session/support/class-session-fixtures';
import { futureDateOnWeekday } from '../user/support/user-fixtures';
import {
  createBooking,
  createServiceForBusiness,
  editBooking,
  editBookingPayload,
  registerBooking,
  registerBookingPayload,
} from './support/booking-fixtures';

// A Monday 1-7 days out: a working day inside the 10-day scheduling window.
const DATE = futureDateOnWeekday(1, 1);
// New York wall-clock time, where the test business is: the booking page
// refuses times outside the team member's 09:00 to 17:00 there.
const at = (time: string) => workingHourToUTC(DATE, time, 'America/New_York');

describe('Booking conflicts are checked per team member', () => {
  const ctx = setupClassSessionTestContext();

  async function setup() {
    const world = await createClassSessionWorld(ctx);
    // Half-hour slots from 09:00 for both team members, so the booking page takes the times below
    const serviceId = await createServiceForBusiness(ctx, world.businessId, {
      associatedUsers: [world.providerId, world.otherStaffId],
      durationInMins: 30,
      bufferTimeInMins: 0,
    });
    const token = await tokenAs(
      ctx,
      'Admin',
      world.businessId,
      world.otherStaffId,
    );
    return { world, serviceId, token };
  }

  const payloadFor = (
    world: ClassSessionWorld,
    serviceId: string,
    userId: string,
    start: string,
    end: string,
  ) =>
    registerBookingPayload(
      world.businessId,
      serviceId,
      userId,
      world.customerIds[0],
      {
        bookingStartTime: at(start),
        bookingEndTime: at(end),
      },
    );

  const bookPublicly = (
    world: ClassSessionWorld,
    serviceId: string,
    userId: string,
    start: string,
    end: string,
  ) =>
    request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId: world.businessId,
        serviceId,
        userId,
        bookingStartTime: at(start),
        bookingEndTime: at(end),
        contact: {
          firstName: 'Rae',
          lastName: 'Guest',
          email: `conflicts.${world.businessId}@example.com`,
          phone: '+1 555 0100',
        },
      });

  it('lets staff book two team members at the same time, but not one twice', async () => {
    const { world, serviceId, token } = await setup();
    const { providerId, otherStaffId } = world;
    await createBooking(
      ctx,
      payloadFor(world, serviceId, providerId, '10:00', '10:30'),
      token,
    );

    const other = await registerBooking(
      ctx,
      payloadFor(world, serviceId, otherStaffId, '10:00', '10:30'),
      token,
    );
    const same = await registerBooking(
      ctx,
      payloadFor(world, serviceId, providerId, '10:15', '10:45'),
      token,
    );

    expect(other.status).toBe(201);
    expect(same.status).toBe(409);
  });

  it('applies the same rule to the public booking page', async () => {
    const { world, serviceId, token } = await setup();
    const { providerId, otherStaffId } = world;
    await createBooking(
      ctx,
      payloadFor(world, serviceId, providerId, '10:00', '10:30'),
      token,
    );

    const other = await bookPublicly(
      world,
      serviceId,
      otherStaffId,
      '10:00',
      '10:30',
    );
    const same = await bookPublicly(
      world,
      serviceId,
      providerId,
      '10:00',
      '10:30',
    );

    expect(other.status).toBe(201);
    expect(same.status).toBe(409);
  });

  it('rejects reassigning a booking to a team member who is busy', async () => {
    const { world, serviceId, token } = await setup();
    const { providerId, otherStaffId } = world;
    await createBooking(
      ctx,
      payloadFor(world, serviceId, providerId, '10:00', '10:30'),
      token,
    );
    const booking = await createBooking(
      ctx,
      payloadFor(world, serviceId, otherStaffId, '10:00', '10:30'),
      token,
    );

    const response = await editBooking(
      ctx,
      booking.id,
      editBookingPayload({
        bookingStartTime: at('10:00'),
        bookingEndTime: at('10:30'),
        serviceId,
        customerId: world.customerIds[0],
        userId: providerId,
      }),
      token,
    );

    expect(response.status).toBe(409);
  });

  it('treats a class session as busy time for the person running it only', async () => {
    const { world, serviceId, token } = await setup();
    const { providerId, otherStaffId } = world;
    await createClassSession(ctx, world, {
      startTime: at('10:00'),
      endTime: at('11:00'),
    });

    const book = (userId: string, start: string, end: string) =>
      registerBooking(
        ctx,
        payloadFor(world, serviceId, userId, start, end),
        token,
      );

    expect((await book(providerId, '10:30', '11:00')).status).toBe(409);
    expect(
      (await bookPublicly(world, serviceId, providerId, '10:00', '10:30'))
        .status,
    ).toBe(409);
    expect((await book(otherStaffId, '10:30', '11:00')).status).toBe(201);
    // Starts exactly when the class ends.
    expect((await book(providerId, '11:00', '11:30')).status).toBe(201);
  });

  it('leaves class session times out of the free slots', async () => {
    const { world } = await setup();
    await createClassSession(ctx, world, {
      startTime: at('10:00'),
      endTime: at('11:00'),
    });

    const startsFor = async (userId: string) => {
      const response = await request(ctx.app.getHttpServer())
        .get(endpointFor(USER_ENDPOINTS.FREE_SLOTS, { userId }))
        .query({
          businessId: world.businessId,
          date: DATE,
          durationInMins: 60,
          bufferTimeInMins: 0,
          businessTimezone: 'UTC',
        })
        .expect(200);
      return successBody<{ startTime: string }[]>(response).data.map(
        (slot) => slot.startTime,
      );
    };

    const provider = await startsFor(world.providerId);
    expect(provider).not.toContain(at('10:00'));
    expect(provider).toContain(at('11:00'));
    expect(await startsFor(world.otherStaffId)).toContain(at('10:00'));
  });
});
