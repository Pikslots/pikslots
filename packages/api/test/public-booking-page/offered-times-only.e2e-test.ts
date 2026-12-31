import request from 'supertest';
import { workingHourToUTC } from '@pikslots/datetime';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { waitFor } from '../common/wait-for';
import { CustomerManageBookingTokenService } from '../../src/shared/customer-manage-booking/customer.manage.booking.token.service';
import { futureDateOnWeekday } from '../user/support/user-fixtures';
import { setupBookingTestContext } from '../booking/support/booking-test-context';
import {
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
} from '../booking/support/booking-fixtures';

// The test business is in New York and its team members work 09:00 to 17:00,
// Monday to Friday. The service takes 30 minutes with no buffer, so the booking
// page offers 09:00, 09:30, 10:00 and so on. Times below are New York times.
const ZONE = 'America/New_York';
const MONDAY = futureDateOnWeekday(1, 1); // 1-7 days out, inside the 10-day scheduling window
const SATURDAY = futureDateOnWeekday(6, 1);
const at = (time: string, date = MONDAY) => workingHourToUTC(date, time, ZONE);
const HALF_HOUR_MS = 30 * 60_000;

interface SentEmail {
  to: string;
  template: string;
  context: { otp?: string };
}

/**
 * The public endpoints take a booking only at a time the booking page offers,
 * for a team member and service it lists. Everything else here can only come
 * from a hand-written request.
 */
describe('The booking page API only takes what the page offers', () => {
  const ctx = setupBookingTestContext();
  const server = () => ctx.app.getHttpServer();

  async function setup(service: { isHiddenFromBookingPage?: boolean } = {}) {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const serviceId = await createServiceForBusiness(ctx, businessId, {
      associatedUsers: [userId],
      durationInMins: 30,
      bufferTimeInMins: 0,
      ...service,
    });
    return { businessId, userId, serviceId };
  }

  type World = Awaited<ReturnType<typeof setup>>;

  const book = (
    world: World,
    bookingStartTime: string,
    body: Record<string, unknown> = {},
  ) =>
    request(server())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId: world.businessId,
        serviceId: world.serviceId,
        userId: world.userId,
        bookingStartTime,
        contact: {
          firstName: 'Rae',
          lastName: 'Guest',
          email: `offered.${world.businessId}@example.com`,
          phone: '+1 555 0100',
        },
        ...body,
      });

  const bookings = (businessId: string) =>
    ctx.db
      .selectFrom('bookings')
      .select(['id', 'booking_start_time', 'booking_end_time'])
      .where('business_id', '=', businessId)
      .execute();

  const customers = (businessId: string) =>
    ctx.db
      .selectFrom('customers')
      .select('id')
      .where('business_id', '=', businessId)
      .execute();

  describe(`POST ${PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER}`, () => {
    it.each([
      ['off the slot grid', at('10:37')],
      ['at 3 AM', at('03:00')],
      ['on a Saturday', at('10:00', SATURDAY)],
    ])(
      'answers 409 for a time %s, and saves no booking or customer',
      async (_what, start) => {
        const world = await setup();

        await book(world, start).expect(409);

        expect(await bookings(world.businessId)).toHaveLength(0);
        expect(await customers(world.businessId)).toHaveLength(0);
      },
    );

    it.each([
      ['three hours later', 6 * HALF_HOUR_MS],
      ['before the start', -2 * HALF_HOUR_MS],
      ['equal to the start', 0],
    ])(
      "ends the booking after the service's 30 minutes when the request says the end is %s",
      async (_what, offsetMs) => {
        const world = await setup();
        const start = at('10:00');

        await book(world, start, {
          bookingEndTime: new Date(Date.parse(start) + offsetMs).toISOString(),
        }).expect(201);

        const [row] = await bookings(world.businessId);
        expect(row.booking_start_time.toISOString()).toBe(start);
        expect(row.booking_end_time.toISOString()).toBe(at('10:30'));
      },
    );

    it('takes a booking without an end time', async () => {
      const world = await setup();

      await book(world, at('09:30')).expect(201);

      const [row] = await bookings(world.businessId);
      expect(row.booking_end_time.toISOString()).toBe(at('10:00'));
    });

    it('answers 403 for a team member who is not assigned to the service', async () => {
      const world = await setup();
      const { id: other } = await createStaffUser(
        ctx,
        world.businessId,
        'Standard',
      );

      await book({ ...world, userId: other }, at('10:00')).expect(403);

      expect(await bookings(world.businessId)).toHaveLength(0);
      expect(await customers(world.businessId)).toHaveLength(0);
    });

    it.each(['suspended', 'inactive'] as const)(
      'answers 403 for a %s team member',
      async (status) => {
        const world = await setup();
        await ctx.db
          .updateTable('users')
          .set({ status })
          .where('id', '=', world.userId)
          .execute();

        await book(world, at('10:00')).expect(403);

        expect(await bookings(world.businessId)).toHaveLength(0);
      },
    );

    it('answers 404 for a service hidden from the booking page', async () => {
      const world = await setup({ isHiddenFromBookingPage: true });

      await book(world, at('10:00')).expect(404);

      expect(await bookings(world.businessId)).toHaveLength(0);
    });
  });

  describe(`POST ${PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_RESCHEDULE}`, () => {
    /** A booking at 10:00 made from the page, its "Manage booking" link and a code to reschedule it with. */
    async function bookedWithCode() {
      const world = await setup();
      const row = await ctx.db
        .selectFrom('businesses')
        .select('booking_setup')
        .where('id', '=', world.businessId)
        .executeTakeFirstOrThrow();
      await ctx.db
        .updateTable('businesses')
        .set({
          booking_setup: { ...row.booking_setup, allowRescheduling: true },
        })
        .where('id', '=', world.businessId)
        .execute();

      const email = `offered.${world.businessId}@example.com`;
      await book(world, at('10:00')).expect(201);
      const [booking] = await bookings(world.businessId);

      const token = ctx.app.get(CustomerManageBookingTokenService).sign({
        bookingId: booking.id,
        businessId: world.businessId,
        bookingStartTime: booking.booking_start_time.toISOString(),
        bookingEndTime: booking.booking_end_time.toISOString(),
      });
      await request(server())
        .post(
          endpointFor(
            PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_REQUEST_CODE,
            { token },
          ),
        )
        .send({ action: 'reschedule' })
        .expect(202);

      const codeEmail = () =>
        ctx.sentEmails.mock.calls
          .map(([sent]) => sent as SentEmail)
          .find((sent) => sent.to === email && sent.template === 'otp');
      await waitFor(() => Promise.resolve(!!codeEmail()));

      return {
        world,
        bookingId: booking.id,
        token,
        code: codeEmail()!.context.otp!,
      };
    }

    const reschedule = (
      token: string,
      code: string,
      bookingStartTime: string,
    ) =>
      request(server())
        .post(
          endpointFor(
            PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_RESCHEDULE,
            { token },
          ),
        )
        .send({ code, bookingStartTime });

    it('refuses a time the page does not offer, keeps the code, then moves the booking to one it does', async () => {
      const { world, token, code } = await bookedWithCode();

      for (const start of [at('10:17'), at('03:00', SATURDAY), at('03:00')]) {
        const refused = await reschedule(token, code, start);
        expect(refused.status).toBe(409);
      }
      const [unmoved] = await bookings(world.businessId);
      expect(unmoved.booking_start_time.toISOString()).toBe(at('10:00'));

      // The refusals didn't use up the code
      const moved = await reschedule(token, code, at('11:30'));
      expect(moved.status).toBe(200);
      const [row] = await bookings(world.businessId);
      expect(row.booking_start_time.toISOString()).toBe(at('11:30'));
      expect(row.booking_end_time.toISOString()).toBe(at('12:00'));
    });
  });
});
