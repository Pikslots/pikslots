import request from 'supertest';
import {
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
  type BookingItemResponse,
  type FindBookingByIdResponse,
} from '@pikslots/shared';

import { CustomerManageBookingTokenService } from '../../src/shared/customer-manage-booking/customer.manage.booking.token.service';

import { endpointFor } from '../common/endpoint-path';
import { successBody } from '../common/http-envelope';
import { waitFor } from '../common/wait-for';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createBooking,
  createCustomerForBusiness,
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
  editBooking,
  editBookingPayload,
  findAllBookingsByBusinessForCustomer,
  findBookingById,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';

interface SentEmail {
  to: string;
  template: string;
  context: Record<string, unknown>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** A half-hour slot `days` from now, far enough ahead for the customer to still cancel it. */
function slotInDays(days: number) {
  const start = new Date(Date.now() + days * DAY_MS);
  start.setUTCHours(10, 0, 0, 0);
  return {
    bookingStartTime: start.toISOString(),
    bookingEndTime: new Date(start.getTime() + 30 * 60_000).toISOString(),
  };
}

describe('A cancelled booking says who cancelled it', () => {
  const ctx = setupBookingTestContext();

  async function world() {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Admin');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Admin', businessId, userId);
    // customers may cancel from their link, at any time before the start
    const business = await ctx.db
      .selectFrom('businesses')
      .select(['booking_setup', 'booking_policies'])
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({
        booking_setup: { ...business.booking_setup, allowCancellations: true },
        booking_policies: {
          ...business.booking_policies,
          cancellationPolicy: null,
        },
      })
      .where('id', '=', businessId)
      .execute();

    const customer = await ctx.db
      .selectFrom('customers')
      .select('email')
      .where('id', '=', customerId)
      .executeTakeFirstOrThrow();

    return {
      businessId,
      userId,
      customerId,
      serviceId,
      token,
      customerEmail: customer.email!,
    };
  }

  async function book(w: Awaited<ReturnType<typeof world>>, days: number) {
    const payload = registerBookingPayload(
      w.businessId,
      w.serviceId,
      w.userId,
      w.customerId,
      { ...slotInDays(days), status: 'confirmed' },
    );
    const created = await createBooking(ctx, payload, w.token);
    return { ...created, payload };
  }

  /** The customer's bookings as the dashboard lists them. */
  async function listed(w: Awaited<ReturnType<typeof world>>) {
    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      w.businessId,
      w.customerId,
      w.token,
    );
    expect(response.status).toBe(200);
    return successBody<BookingItemResponse[]>(response).data;
  }

  const setStatus = (
    w: Awaited<ReturnType<typeof world>>,
    booking: Awaited<ReturnType<typeof book>>,
    status: 'cancelled' | 'confirmed',
  ) =>
    editBooking(
      ctx,
      booking.id,
      editBookingPayload(
        {
          bookingStartTime: booking.payload.bookingStartTime,
          bookingEndTime: booking.payload.bookingEndTime,
          serviceId: w.serviceId,
          customerId: w.customerId,
          userId: w.userId,
        },
        { status },
      ),
      w.token,
    );

  it('keeps a booking the customer cancelled from their link, as cancelled by the customer', async () => {
    const w = await world();
    const booking = await book(w, 5);
    const linkToken = ctx.app.get(CustomerManageBookingTokenService).sign({
      bookingId: booking.id,
      businessId: w.businessId,
      bookingStartTime: booking.payload.bookingStartTime,
      bookingEndTime: booking.payload.bookingEndTime,
    });

    await request(ctx.app.getHttpServer())
      .post(
        endpointFor(
          PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_REQUEST_CODE,
          { token: linkToken },
        ),
      )
      .send({ action: 'cancel' })
      .expect((res) => expect(res.status).toBeLessThan(300));

    const codeEmail = (): SentEmail | undefined =>
      ctx.sentEmails.mock.calls
        .map(([email]) => email as SentEmail)
        .find(
          (email) =>
            email.to === w.customerEmail &&
            typeof email.context.otp === 'string',
        );
    await waitFor(() => codeEmail() !== undefined);

    await request(ctx.app.getHttpServer())
      .post(
        endpointFor(
          PUBLIC_BOOKING_PAGE_ENDPOINTS.CUSTOMER_MANAGE_BOOKING_CANCEL,
          { token: linkToken },
        ),
      )
      .send({ code: codeEmail()!.context.otp })
      .expect((res) => expect(res.status).toBeLessThan(300));

    // still listed for the business, not deleted
    const bookings = await listed(w);
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      id: booking.id,
      status: 'cancelled',
      cancellation: { by: 'customer', userId: null },
    });
    expect(Date.parse(bookings[0].cancellation!.at)).not.toBeNaN();

    // its time is free again
    const again = await book(w, 5);
    expect(again.id).not.toBe(booking.id);
  });

  it('names the team member who cancelled, keeps them through later edits, and forgets them once the booking is active again', async () => {
    const w = await world();
    const booking = await book(w, 6);

    expect((await listed(w))[0].cancellation).toBeNull();

    expect((await setStatus(w, booking, 'cancelled')).status).toBe(200);
    const cancelled = (await listed(w))[0];
    expect(cancelled.cancellation).toMatchObject({
      by: 'team',
      userId: w.userId,
    });

    // saving it again as cancelled doesn't move the time or the name
    expect((await setStatus(w, booking, 'cancelled')).status).toBe(200);
    const byId = await findBookingById(ctx, booking.id, w.token);
    expect(
      successBody<FindBookingByIdResponse>(byId).data.cancellation,
    ).toEqual(cancelled.cancellation);

    expect((await setStatus(w, booking, 'confirmed')).status).toBe(200);
    expect((await listed(w))[0]).toMatchObject({
      status: 'confirmed',
      cancellation: null,
    });
  });
});
