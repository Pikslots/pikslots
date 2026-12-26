import type { FindBookingByIdResponse } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import {
  futureDateOnWeekday,
  getFreeSlotsForUser,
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
  findBookingById,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';

const DATE = futureDateOnWeekday(1, 1); // a Monday, so a working day
const START = `${DATE}T10:00:00.000Z`;
const END = `${DATE}T10:30:00.000Z`;

const shiftDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

// To check a server ahead of UTC, run this with TZ=Asia/Karachi.
describe('Booking date', () => {
  const ctx = setupBookingTestContext();

  async function setup() {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const { id } = await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, userId, customerId, {
        bookingDate: DATE,
        bookingStartTime: START,
        bookingEndTime: END,
      }),
      token,
    );
    return { id, businessId, userId, customerId, serviceId, token };
  }

  const storedDate = async (id: string) => {
    const row = await ctx.db
      .selectFrom('bookings')
      .select('booking_date')
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    return row.booking_date;
  };

  const storeDate = (id: string, date: string) =>
    ctx.db
      .updateTable('bookings')
      .set({ booking_date: date })
      .where('id', '=', id)
      .execute();

  const freeStarts = async (userId: string, businessId: string) => {
    const response = await getFreeSlotsForUser(ctx, userId, businessId, DATE);
    expect(response.status).toBe(200);
    return successBody<{ startTime: string }[]>(response).data.map(
      (slot) => slot.startTime,
    );
  };

  it('returns the stored date, and a notes-only edit keeps it', async () => {
    const booking = await setup();
    const fetched = await findBookingById(ctx, booking.id, booking.token);
    const { bookingDate } = successBody<FindBookingByIdResponse>(fetched).data;
    expect(bookingDate).toBe(DATE);

    const response = await editBooking(
      ctx,
      booking.id,
      {
        ...editBookingPayload({
          bookingDate,
          bookingStartTime: START,
          bookingEndTime: END,
          serviceId: booking.serviceId,
          customerId: booking.customerId,
          userId: booking.userId,
        }),
        notes: 'Bring photos',
      },
      booking.token,
    );

    expect(response.status).toBe(200);
    expect(await storedDate(booking.id)).toBe(DATE);
    expect(await freeStarts(booking.userId, booking.businessId)).not.toContain(
      START,
    );
  });

  it('never offers a booked time, even when the stored date is wrong', async () => {
    const booking = await setup();
    await storeDate(booking.id, shiftDays(DATE, -1));

    const starts = await freeStarts(booking.userId, booking.businessId);

    expect(starts.length).toBeGreaterThan(0);
    expect(starts).not.toContain(START);
  });
});
