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
        bookingStartTime: START,
        bookingEndTime: END,
      }),
      token,
    );
    return { id, businessId, userId, customerId, serviceId, token };
  }

  const fetchBooking = async (id: string, token: string) =>
    successBody<FindBookingByIdResponse>(await findBookingById(ctx, id, token))
      .data;

  const freeStarts = async (userId: string, businessId: string) => {
    const response = await getFreeSlotsForUser(ctx, userId, businessId, DATE);
    expect(response.status).toBe(200);
    return successBody<{ startTime: string }[]>(response).data.map(
      (slot) => slot.startTime,
    );
  };

  it('gives only the start and end time, which a notes-only edit keeps', async () => {
    const booking = await setup();
    const fetched = await fetchBooking(booking.id, booking.token);
    expect(fetched).not.toHaveProperty('bookingDate');
    expect(fetched.bookingStartTime).toBe(START);

    const response = await editBooking(
      ctx,
      booking.id,
      {
        ...editBookingPayload({
          bookingStartTime: fetched.bookingStartTime,
          bookingEndTime: fetched.bookingEndTime,
          serviceId: booking.serviceId,
          customerId: booking.customerId,
          userId: booking.userId,
        }),
        notes: 'Bring photos',
      },
      booking.token,
    );

    expect(response.status).toBe(200);
    const edited = await fetchBooking(booking.id, booking.token);
    expect(edited.bookingStartTime).toBe(START);
    expect(edited.bookingEndTime).toBe(END);
  });

  it('never offers a booked time as free', async () => {
    const booking = await setup();

    const starts = await freeStarts(booking.userId, booking.businessId);

    expect(starts.length).toBeGreaterThan(0);
    expect(starts).not.toContain(START);
  });
});
