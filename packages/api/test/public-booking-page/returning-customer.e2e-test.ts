import request from 'supertest';
import { workingHourToUTC } from '@pikslots/datetime';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';

import { futureDateOnWeekday } from '../user/support/user-fixtures';
import { setupBookingTestContext } from '../booking/support/booking-test-context';
import {
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
} from '../booking/support/booking-fixtures';

// The test business is in New York and its team members work 09:00 to 17:00,
// Monday to Friday. The service takes 30 minutes, so each booking below takes
// the next half hour of the same Monday.
const MONDAY = futureDateOnWeekday(1, 1);
const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'];

/**
 * A booking page visitor is a returning customer only when both their email
 * and their phone are an existing customer's. Anything else makes a new
 * customer, and a booking is never refused over contact details.
 */
describe('Who a booking page visitor is', () => {
  const ctx = setupBookingTestContext();

  async function setup() {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const serviceId = await createServiceForBusiness(ctx, businessId, {
      associatedUsers: [userId],
      durationInMins: 30,
      bufferTimeInMins: 0,
    });
    let next = 0;

    const book = async (contact: {
      firstName: string;
      lastName: string;
      email?: string;
      phone?: string;
    }) => {
      const res = await request(ctx.app.getHttpServer())
        .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
        .send({
          businessId,
          serviceId,
          userId,
          bookingStartTime: workingHourToUTC(
            MONDAY,
            SLOTS[next++],
            'America/New_York',
          ),
          contact,
        });
      expect(res.status).toBe(201);
      const booking = await ctx.db
        .selectFrom('bookings')
        .select('customer_id')
        .where('business_id', '=', businessId)
        .orderBy('created_at', 'desc')
        .executeTakeFirstOrThrow();
      return booking.customer_id;
    };

    const customers = () =>
      ctx.db
        .selectFrom('customers')
        .select(['id', 'first_name', 'email', 'primary_phone'])
        .where('business_id', '=', businessId)
        .orderBy('created_at')
        .execute();

    return { book, customers };
  }

  it('books for the same customer when email and phone are theirs, however they are typed', async () => {
    const { book, customers } = await setup();

    const first = await book({
      firstName: 'Cara',
      lastName: 'Guest',
      email: 'Cara.Guest@example.com',
      phone: '+1 (555) 010-0100',
    });
    const second = await book({
      firstName: 'cara',
      lastName: 'GUEST',
      email: 'cara.guest@EXAMPLE.com',
      phone: '+15550100100',
    });

    expect(second).toBe(first);
    expect(await customers()).toEqual([
      {
        id: first,
        first_name: 'Cara',
        email: 'cara.guest@example.com',
        primary_phone: '+1 (555) 010-0100',
      },
    ]);
  });

  it('makes a new customer when only the email or only the phone is known', async () => {
    const { book, customers } = await setup();

    const cara = await book({
      firstName: 'Cara',
      lastName: 'Guest',
      email: 'cara.guest@example.com',
      phone: '+1 555 010 0100',
    });
    const newPhone = await book({
      firstName: 'Cara',
      lastName: 'Guest',
      email: 'cara.guest@example.com',
      phone: '+1 555 010 0199',
    });
    const familyMember = await book({
      firstName: 'Dana',
      lastName: 'Guest',
      email: 'dana.guest@example.com',
      phone: '+1 555 010 0100',
    });

    expect(new Set([cara, newPhone, familyMember]).size).toBe(3);
    expect(await customers()).toHaveLength(3);
  });

  it('matches a customer without an email by phone alone, and not by name', async () => {
    const { book, customers } = await setup();

    const first = await book({
      firstName: 'Eli',
      lastName: 'Guest',
      phone: '+1 555 010 0100',
    });
    const samePhone = await book({
      firstName: 'Eli',
      lastName: 'Guest',
      phone: '+1-555-010-0100',
    });
    const sameName = await book({
      firstName: 'Eli',
      lastName: 'Guest',
      phone: '+1 555 010 0177',
    });

    expect(samePhone).toBe(first);
    expect(sameName).not.toBe(first);
    expect(await customers()).toHaveLength(2);
  });
});
