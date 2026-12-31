import request from 'supertest';
import { workingHourToUTC } from '@pikslots/datetime';
import {
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
  USER_ENDPOINTS,
  type CustomerManageBookingResponse,
} from '@pikslots/shared';

import { CustomerManageBookingTokenService } from '../../src/shared/customer-manage-booking/customer.manage.booking.token.service';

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

  describe('a booking whose status is set to cancelled', () => {
    const freeStartsFor = async (world: ClassSessionWorld, userId: string) => {
      const response = await request(ctx.app.getHttpServer())
        .get(endpointFor(USER_ENDPOINTS.FREE_SLOTS, { userId }))
        .query({
          businessId: world.businessId,
          date: DATE,
          durationInMins: 30,
          bufferTimeInMins: 0,
          businessTimezone: 'UTC',
        })
        .expect(200);
      return successBody<{ startTime: string }[]>(response).data.map(
        (slot) => slot.startTime,
      );
    };

    async function cancelledBooking() {
      const { world, serviceId, token } = await setup();
      const payload = payloadFor(
        world,
        serviceId,
        world.providerId,
        '10:00',
        '10:30',
      );
      const booking = await createBooking(ctx, payload, token);
      expect(await freeStartsFor(world, world.providerId)).not.toContain(
        at('10:00'),
      );

      const cancelled = await editBooking(
        ctx,
        booking.id,
        editBookingPayload(
          {
            bookingStartTime: payload.bookingStartTime,
            bookingEndTime: payload.bookingEndTime,
            serviceId,
            customerId: world.customerIds[0],
            userId: world.providerId,
          },
          { status: 'cancelled' },
        ),
        token,
      );
      expect(cancelled.status).toBe(200);

      return { world, serviceId, token, booking, payload };
    }

    it('gives its time back to the free slots and to new bookings', async () => {
      const { world, serviceId, token } = await cancelledBooking();

      expect(await freeStartsFor(world, world.providerId)).toContain(
        at('10:00'),
      );
      const staff = await registerBooking(
        ctx,
        payloadFor(world, serviceId, world.providerId, '10:00', '10:30'),
        token,
      );
      expect(staff.status).toBe(201);
    });

    it('gives its time back to the public booking page', async () => {
      const { world, serviceId } = await cancelledBooking();

      const online = await bookPublicly(
        world,
        serviceId,
        world.providerId,
        '10:00',
        '10:30',
      );

      expect(online.status).toBe(201);
    });

    it('cannot be made active again once its time is taken', async () => {
      const { world, serviceId, token, booking, payload } =
        await cancelledBooking();
      await createBooking(
        ctx,
        payloadFor(world, serviceId, world.providerId, '10:00', '10:30'),
        token,
      );

      const reactivated = await editBooking(
        ctx,
        booking.id,
        editBookingPayload(
          {
            bookingStartTime: payload.bookingStartTime,
            bookingEndTime: payload.bookingEndTime,
            serviceId,
            customerId: world.customerIds[0],
            userId: world.providerId,
          },
          { status: 'confirmed' },
        ),
        token,
      );

      expect(reactivated.status).toBe(409);
    });

    it("still shows on the customer's booking link, as cancelled with nothing to do", async () => {
      const { world, booking, payload } = await cancelledBooking();
      const linkToken = ctx.app.get(CustomerManageBookingTokenService).sign({
        bookingId: booking.id,
        businessId: world.businessId,
        bookingStartTime: payload.bookingStartTime,
        bookingEndTime: payload.bookingEndTime,
      });

      const response = await request(ctx.app.getHttpServer())
        .get(
          endpointFor(PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING, {
            token: linkToken,
          }),
        )
        .expect(200);

      expect(
        successBody<CustomerManageBookingResponse>(response).data,
      ).toMatchObject({
        status: 'cancelled',
        reschedule: { allowed: false, blockedReason: 'cancelled' },
        cancel: { allowed: false, blockedReason: 'cancelled' },
      });
    });
  });

  it.each(['completed', 'no_show'] as const)(
    'refuses %s for a booking that has not started',
    async (status) => {
      const { world, serviceId, token } = await setup();

      const response = await registerBooking(
        ctx,
        {
          ...payloadFor(world, serviceId, world.providerId, '10:00', '10:30'),
          status,
        },
        token,
      );

      expect(response.status).toBe(422);
    },
  );

  it('refuses a status outside the fixed set', async () => {
    const { world, serviceId, token } = await setup();

    const response = await registerBooking(
      ctx,
      {
        ...payloadFor(world, serviceId, world.providerId, '10:00', '10:30'),
        status: 'Rescheduled by phone' as never, // free text, as the old label took
      },
      token,
    );

    expect(response.status).toBe(400);
  });
});
