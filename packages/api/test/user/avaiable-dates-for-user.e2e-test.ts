import { randomUUID } from 'node:crypto';
import { USER_ENDPOINTS } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  setUserStatus,
  registerServiceForBusiness,
  registerCustomerForBusiness,
  insertBooking,
  insertBreak,
  insertClassSession,
  insertTimeoff,
  getFreeSlotsForUser,
  getAvailableDatesForBooking,
  futureDateOnWeekday,
  type GetFreeSlotsOverrides,
} from './support/user-fixtures';

describe(`POST ${USER_ENDPOINTS.AVAILABLE_DATES}`, () => {
  const ctx = setupUserTestContext();

  it('returns candidate dates that never fall on a day disabled in working hours', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(200);
    const data = successBody<{ dates: string[] }>(response).data;
    expect(data.dates.length).toBeGreaterThan(0);
    // DEFAULT_WORKING_HOURS disables Saturday (6) and Sunday (0)
    const weekdays = data.dates.map((d) =>
      new Date(`${d}T00:00:00.000Z`).getUTCDay(),
    );
    expect(weekdays).not.toContain(0);
    expect(weekdays).not.toContain(6);
  });

  it('excludes a near-term date fully blocked by an all-day timeoff', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);
    // A weekday just 2 days out — virtually certain to fall inside any
    // realistic business scheduling window, even a short one. We can't
    // assert the window's exact size without the domain package, so this
    // sticks to "very near future" rather than a specific day count.
    const nearWeekday = futureDateOnWeekday(1, 2);

    await insertTimeoff(ctx, {
      businessId,
      userId,
      startDateTimeIso: `${nearWeekday}T00:00:00.000Z`,
      endDateTimeIso: `${nearWeekday}T23:59:59.000Z`,
      allDay: true,
    });

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(200);
    const data = successBody<{ dates: string[] }>(response).data;
    expect(data.dates).not.toContain(nearWeekday);
  });

  it('excludes a later repeat of a weekly all-day timeoff', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);
    const nearMonday = futureDateOnWeekday(1, 2);
    const firstMonday = new Date(`${nearMonday}T00:00:00.000Z`);
    firstMonday.setUTCDate(firstMonday.getUTCDate() - 21);

    await insertTimeoff(ctx, {
      businessId,
      userId,
      startDateTimeIso: firstMonday.toISOString(),
      endDateTimeIso: firstMonday.toISOString(),
      allDay: true,
      recurrence: 'FREQ=WEEKLY',
    });

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(200);
    const data = successBody<{ dates: string[] }>(response).data;
    expect(data.dates.length).toBeGreaterThan(0);
    expect(data.dates).not.toContain(nearMonday);
  });

  it('returns 404 for a user that does not exist', async () => {
    const response = await getAvailableDatesForBooking(
      ctx,
      randomUUID(),
      randomUUID(),
      randomUUID(),
    );

    expect(response.status).toBe(404);
  });

  it("returns 404 for a real user asked about under another business's id", async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: otherBusinessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      otherBusinessId,
      serviceId,
    );

    expect(response.status).toBe(404);
  });

  it('returns 403 for a suspended user', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);
    await setUserStatus(ctx, userId, 'suspended', 'Payment overdue');

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(403);
  });

  it('returns 403 for an inactive user', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);
    await setUserStatus(ctx, userId, 'inactive');

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(403);
  });

  it('works with no auth token at all (this is a public booking-page endpoint)', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const { id: serviceId } = await registerServiceForBusiness(ctx, businessId);

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      businessId,
      serviceId,
    );

    expect(response.status).toBe(200);
  });

  it('returns 400 when businessId is an empty string', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

    const response = await getAvailableDatesForBooking(
      ctx,
      userId,
      '', // empty -> fails PikSlotsStringValidation(1, 100)
      randomUUID(),
    );

    expect(response.status).toBe(400);
  });

  it('returns 400 without a valid duration', async () => {
    const response = await getAvailableDatesForBooking(
      ctx,
      randomUUID(),
      randomUUID(),
      randomUUID(),
      { durationInMins: 0 },
    );

    expect(response.status).toBe(400);
  });

  describe('days without a free slot', () => {
    // Close enough to fall inside the default 10-day scheduling window.
    const monday = futureDateOnWeekday(1, 2);

    async function setup() {
      const { id: businessId } = await createBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const { id: serviceId } = await registerServiceForBusiness(
        ctx,
        businessId,
      );
      const { id: customerId } = await registerCustomerForBusiness(
        ctx,
        businessId,
      );
      const book = (start: string, end: string) =>
        insertBooking(ctx, {
          businessId,
          serviceId,
          customerId,
          userId,
          startTimeIso: `${monday}T${start}:00.000Z`,
          endTimeIso: `${monday}T${end}:00.000Z`,
        });
      const dates = async (overrides: GetFreeSlotsOverrides = {}) => {
        const response = await getAvailableDatesForBooking(
          ctx,
          userId,
          businessId,
          serviceId,
          overrides,
        );
        expect(response.status).toBe(200);
        return successBody<{ dates: string[] }>(response).data.dates;
      };
      const slots = async (
        date: string,
        overrides: GetFreeSlotsOverrides = {},
      ) =>
        successBody<unknown[]>(
          await getFreeSlotsForUser(ctx, userId, businessId, date, overrides),
        ).data;
      return { businessId, userId, book, dates, slots };
    }

    it('leaves out a fully booked day and keeps the others', async () => {
      const { book, dates } = await setup();
      const before = await dates();
      expect(before).toContain(monday);
      await book('09:00', '17:00');

      expect(await dates()).toEqual(before.filter((date) => date !== monday));
    });

    it('goes by the length of the appointment', async () => {
      const { book, dates } = await setup();
      await book('09:30', '17:00'); // leaves 30 minutes

      expect(await dates({ durationInMins: 30 })).toContain(monday);
      expect(await dates({ durationInMins: 60 })).not.toContain(monday);
    });

    it('leaves out a day filled by a booking, a break and a class together', async () => {
      const { businessId, userId, book, dates } = await setup();
      await book('09:00', '12:00');
      await insertBreak(ctx, {
        businessId,
        userId,
        day: 'monday',
        startTime: '12:00',
        endTime: '13:00',
      });
      expect(await dates()).toContain(monday);
      await insertClassSession(ctx, {
        businessId,
        userId,
        startTimeIso: `${monday}T13:00:00.000Z`,
        endTimeIso: `${monday}T17:00:00.000Z`,
      });

      expect(await dates()).not.toContain(monday);
    });

    it('agrees with the free slots, also for a class right at closing time', async () => {
      const { businessId, userId, dates, slots } = await setup();
      await insertClassSession(ctx, {
        businessId,
        userId,
        startTimeIso: `${monday}T17:00:00.000Z`,
        endTimeIso: `${monday}T18:00:00.000Z`,
      });
      const wholeDay = { durationInMins: 480, bufferTimeInMins: 15 };

      expect(await slots(monday, wholeDay)).toEqual([]); // the buffer runs into the class
      const offered = await dates(wholeDay);
      expect(offered).not.toContain(monday);
      expect(offered.length).toBeGreaterThan(0);
      for (const date of offered)
        expect(await slots(date, wholeDay)).not.toEqual([]);
    });
  });
});
