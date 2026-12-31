import request from 'supertest';
import {
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
  USER_ENDPOINTS,
} from '@pikslots/shared';
import type { GetFreeSlotsForUserResponse } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { successBody } from '../common/http-envelope';
import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  registerService,
  workingTimeFromNow,
} from './support/public-booking-page-fixtures';
import { futureDateOnWeekday } from '../user/support/user-fixtures';

const HOUR_MS = 60 * 60 * 1000;

describe('Lead time on public bookings', () => {
  const ctx = setupPublicBookingPageTestContext();

  async function businessWithLeadTime(leadTime: {
    unit: 'minutes' | 'hours' | 'days';
    value: number;
  }) {
    const business = await createBusiness(ctx);
    const row = await ctx.db
      .selectFrom('businesses')
      .select('booking_policies')
      .where('id', '=', business.id)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({ booking_policies: { ...row.booking_policies, leadTime } })
      .where('id', '=', business.id)
      .execute();
    const userId = await createTeamMember(ctx, business.id);
    const service = await registerService(ctx, business.id, {
      title: 'Lead Time Haircut',
      associatedUsers: [userId],
    });
    return { businessId: business.id, userId, serviceId: service.id };
  }

  const register = (
    ids: { businessId: string; userId: string; serviceId: string },
    startsInMs: number,
  ) => {
    const start = new Date(Date.now() + startsInMs);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    return request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        ...ids,
        bookingStartTime: start.toISOString(),
        bookingEndTime: end.toISOString(),
        contact: {
          firstName: 'Lee',
          lastName: 'Guest',
          email: `lead.${Date.now()}@example.com`,
          phone: '+1 555 0100',
        },
      });
  };

  it('rejects a direct booking inside the lead time with 400 and saves nothing', async () => {
    const ids = await businessWithLeadTime({ unit: 'days', value: 1 });

    await register(ids, 2 * HOUR_MS).expect(400);

    const bookings = await ctx.db
      .selectFrom('bookings')
      .select('id')
      .where('business_id', '=', ids.businessId)
      .execute();
    expect(bookings).toHaveLength(0);
  });

  it('accepts a booking after the lead time', async () => {
    const ids = await businessWithLeadTime({ unit: 'hours', value: 2 });

    await register(ids, workingTimeFromNow().getTime() - Date.now()).expect(
      201,
    );
  });

  it('offers no slots inside the lead time, unless the dashboard asks to ignore it', async () => {
    const ids = await businessWithLeadTime({ unit: 'days', value: 30 });
    // A Monday 1-7 days out: a working day, well inside the 30-day lead time.
    const date = futureDateOnWeekday(1, 1);
    const freeSlots = (query: Record<string, unknown>) =>
      request(ctx.app.getHttpServer())
        .get(endpointFor(USER_ENDPOINTS.FREE_SLOTS, { userId: ids.userId }))
        .query({
          businessId: ids.businessId,
          date,
          durationInMins: 30,
          bufferTimeInMins: 0,
          businessTimezone: 'UTC',
          ...query,
        })
        .expect(200);

    const publicSlots = successBody<GetFreeSlotsForUserResponse>(
      await freeSlots({}),
    ).data;
    const dashboardSlots = successBody<GetFreeSlotsForUserResponse>(
      await freeSlots({ ignoreLeadTime: true }),
    ).data;

    expect(publicSlots).toEqual([]);
    expect(dashboardSlots.length).toBeGreaterThan(0);
  });
});
