import request from 'supertest';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';

import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  registerService,
} from './support/public-booking-page-fixtures';

const DAY_MS = 24 * 60 * 60 * 1000;
const CUSTOMERS = 10;

/**
 * Several customers asking for the same team member and time at the same
 * moment, against real Postgres. Only one of them may get the booking.
 */
describe('Customers booking the same time at once', () => {
  const ctx = setupPublicBookingPageTestContext();

  it('gives the time to one customer and answers 409 to the rest', async () => {
    const business = await createBusiness(ctx);
    const userId = await createTeamMember(ctx, business.id);
    const service = await registerService(ctx, business.id, {
      title: 'Race Haircut',
      associatedUsers: [userId],
    });
    const start = new Date(Date.now() + 3 * DAY_MS);
    start.setUTCSeconds(0, 0);
    const end = new Date(start.getTime() + 30 * 60 * 1000);

    const responses = await Promise.all(
      Array.from({ length: CUSTOMERS }, (_, i) =>
        request(ctx.app.getHttpServer())
          .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
          .send({
            businessId: business.id,
            userId,
            serviceId: service.id,
            bookingStartTime: start.toISOString(),
            bookingEndTime: end.toISOString(),
            contact: {
              firstName: 'Racer',
              lastName: `Number${i}`,
              email: `racer.${i}.${Date.now()}@example.com`,
              phone: `+1 555 01${String(i).padStart(2, '0')}`,
            },
          }),
      ),
    );

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, ...Array<number>(CUSTOMERS - 1).fill(409)]);

    const bookings = await ctx.db
      .selectFrom('bookings')
      .select('id')
      .where('business_id', '=', business.id)
      .where('user_id', '=', userId)
      .where('is_deleted', '=', false)
      .execute();
    expect(bookings).toHaveLength(1);
  });
});
