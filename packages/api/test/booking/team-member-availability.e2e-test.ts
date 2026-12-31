import request from 'supertest';
import { workingHourToUTC } from '@pikslots/datetime';
import {
  BOOKING_ENDPOINTS,
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
} from '@pikslots/shared';

import {
  futureDateOnWeekday,
  insertBreak,
  insertTimeoff,
} from '../user/support/user-fixtures';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createBooking,
  createCustomerForBusiness,
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
  editBooking,
  editBookingPayload,
  registerBooking,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';

// The test business is in New York and its team members work 09:00 to 17:00,
// Monday to Friday. Times below are New York wall-clock times.
const ZONE = 'America/New_York';
const MONDAY = futureDateOnWeekday(1, 1); // 1-7 days out, inside the 10-day scheduling window
const SUNDAY = futureDateOnWeekday(0, 1);
const at = (time: string, date = MONDAY) => workingHourToUTC(date, time, ZONE);

interface ErrorBody {
  kind?: string;
  reasons?: string[];
  message: string;
}

describe('Bookings respect working hours, breaks and time off', () => {
  const ctx = setupBookingTestContext();

  async function setup() {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    // Half-hour slots from 09:00, offered for this team member
    const serviceId = await createServiceForBusiness(ctx, businessId, {
      associatedUsers: [userId],
      durationInMins: 30,
      bufferTimeInMins: 0,
    });
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    // 12:00 to 13:00 lunch on Mondays, and Monday 15:00 to 16:00 off
    await insertBreak(ctx, {
      businessId,
      userId,
      day: 'monday',
      startTime: '12:00',
      endTime: '13:00',
    });
    await insertTimeoff(ctx, {
      businessId,
      userId,
      startDateTimeIso: at('15:00'),
      endDateTimeIso: at('16:00'),
      allDay: false,
      timeZone: ZONE,
    });
    return { businessId, userId, customerId, serviceId, token };
  }

  type World = Awaited<ReturnType<typeof setup>>;

  const payload = (
    world: World,
    start: string,
    end: string,
    ignoreAvailability = false,
  ) =>
    registerBookingPayload(
      world.businessId,
      world.serviceId,
      world.userId,
      world.customerId,
      { bookingStartTime: start, bookingEndTime: end, ignoreAvailability },
    );

  const bookPublicly = (world: World, start: string, end: string) =>
    request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId: world.businessId,
        serviceId: world.serviceId,
        userId: world.userId,
        bookingStartTime: start,
        bookingEndTime: end,
        contact: {
          firstName: 'Rae',
          lastName: 'Guest',
          email: `availability.${world.businessId}@example.com`,
          phone: '+1 555 0100',
        },
      });

  const bookingCount = async (businessId: string) =>
    (
      await ctx.db
        .selectFrom('bookings')
        .select('id')
        .where('business_id', '=', businessId)
        .execute()
    ).length;

  // [what, start, end, reason]
  const offTimes: [string, string, string, string][] = [
    ['before opening', at('08:00'), at('08:30'), 'outside_working_hours'],
    ['past closing', at('16:45'), at('17:15'), 'outside_working_hours'],
    [
      'on a day off',
      at('10:00', SUNDAY),
      at('10:30', SUNDAY),
      'outside_working_hours',
    ],
    ['during a break', at('12:30'), at('13:00'), 'break'],
    ['during time off', at('15:30'), at('16:00'), 'time_off'],
  ];

  describe(`POST ${BOOKING_ENDPOINTS.REGISTER} (dashboard)`, () => {
    it.each(offTimes)(
      'answers 409 with the reason for a booking %s, and saves nothing',
      async (_what, start, end, reason) => {
        const world = await setup();

        const response = await registerBooking(
          ctx,
          payload(world, start, end),
          world.token,
        );

        expect(response.status).toBe(409);
        expect(response.body as ErrorBody).toMatchObject({
          kind: 'team_member_unavailable',
          reasons: [reason],
        });
        expect(await bookingCount(world.businessId)).toBe(0);
      },
    );

    it.each(offTimes)(
      'books %s when the user confirms',
      async (_what, start, end) => {
        const world = await setup();

        const response = await registerBooking(
          ctx,
          payload(world, start, end, true),
          world.token,
        );

        expect(response.status).toBe(201);
        expect(await bookingCount(world.businessId)).toBe(1);
      },
    );

    it('books a time inside working hours that touches the break and the time off', async () => {
      const world = await setup();

      const beforeLunch = await registerBooking(
        ctx,
        payload(world, at('11:30'), at('12:00')),
        world.token,
      );
      const afterTimeOff = await registerBooking(
        ctx,
        payload(world, at('16:00'), at('17:00')),
        world.token,
      );

      expect(beforeLunch.status).toBe(201);
      expect(afterTimeOff.status).toBe(201);
    });

    it('does not let the override book over another booking', async () => {
      const world = await setup();
      await createBooking(
        ctx,
        payload(world, at('12:00'), at('12:30'), true),
        world.token,
      );

      const response = await registerBooking(
        ctx,
        payload(world, at('12:15'), at('12:45'), true),
        world.token,
      );

      expect(response.status).toBe(409);
      expect((response.body as ErrorBody).kind).toBeUndefined();
    });
  });

  describe(`PATCH ${BOOKING_ENDPOINTS.EDIT} (dashboard)`, () => {
    async function withBooking() {
      const world = await setup();
      const base = payload(world, at('10:00'), at('10:30'));
      const booking = await createBooking(ctx, base, world.token);
      return { world, base, booking };
    }

    it('answers 409 with the reason when the booking moves into time off, and leaves it where it was', async () => {
      const { world, base, booking } = await withBooking();

      const response = await editBooking(
        ctx,
        booking.id,
        editBookingPayload(base, {
          bookingStartTime: at('15:00'),
          bookingEndTime: at('15:30'),
          ignoreAvailability: false,
        }),
        world.token,
      );

      expect(response.status).toBe(409);
      expect(response.body as ErrorBody).toMatchObject({
        kind: 'team_member_unavailable',
        reasons: ['time_off'],
      });
      const row = await ctx.db
        .selectFrom('bookings')
        .select('booking_start_time')
        .where('id', '=', booking.id)
        .executeTakeFirstOrThrow();
      expect(row.booking_start_time.toISOString()).toBe(at('10:00'));
    });

    it('moves the booking there when the user confirms', async () => {
      const { world, base, booking } = await withBooking();

      const response = await editBooking(
        ctx,
        booking.id,
        editBookingPayload(base, {
          bookingStartTime: at('15:00'),
          bookingEndTime: at('15:30'),
          ignoreAvailability: true,
        }),
        world.token,
      );

      expect(response.status).toBe(200);
    });

    it('edits the notes of a booking that sits outside working hours without asking', async () => {
      const world = await setup();
      const base = payload(world, at('07:00'), at('07:30'), true);
      const booking = await createBooking(ctx, base, world.token);

      const response = await editBooking(
        ctx,
        booking.id,
        editBookingPayload(base, {
          notes: 'Early start agreed by phone',
          ignoreAvailability: false,
        }),
        world.token,
      );

      expect(response.status).toBe(200);
    });
  });

  describe(`POST ${PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER} (booking page)`, () => {
    it.each(offTimes)(
      'answers 409 for a booking %s, and saves no booking or customer',
      async (_what, start, end) => {
        const world = await setup();

        const response = await bookPublicly(world, start, end);

        expect(response.status).toBe(409);
        expect((response.body as ErrorBody).kind).toBeUndefined();
        expect(await bookingCount(world.businessId)).toBe(0);
        const customers = await ctx.db
          .selectFrom('customers')
          .select('id')
          .where('business_id', '=', world.businessId)
          .execute();
        expect(customers).toHaveLength(1); // only the one setup made
      },
    );

    it('books a time inside working hours', async () => {
      const world = await setup();

      const response = await bookPublicly(world, at('10:00'), at('10:30'));

      expect(response.status).toBe(201);
    });
  });
});
