import type { Server } from 'node:http';
import request from 'supertest';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';

import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  registerService,
  publicSlot,
} from './support/public-booking-page-fixtures';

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

    // Supertest starts the server for each request and stops it when that
    // request ends, which cuts off the others still connecting. Listening for
    // the whole test keeps it up until every customer has an answer.
    const server = ctx.app.getHttpServer() as Server;
    await new Promise<void>((resolve) => server.listen(0, resolve));

    const responses = await Promise.all(
      Array.from({ length: CUSTOMERS }, (_, i) =>
        request(server)
          .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
          .send({
            businessId: business.id,
            userId,
            serviceId: service.id,
            bookingStartTime: publicSlot(),
            contact: {
              firstName: 'Racer',
              lastName: `Number${i}`,
              email: `racer.${i}.${Date.now()}@example.com`,
              phone: `+1 555 01${String(i).padStart(2, '0')}`,
            },
          }),
      ),
    );

    await new Promise((resolve) => server.close(resolve));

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
