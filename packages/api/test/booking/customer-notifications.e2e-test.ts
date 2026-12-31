import type {
  BookingStatus,
  BusinessCustomerNotifications,
} from '@pikslots/domain';

import { waitFor } from '../common/wait-for';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createBooking,
  createCustomerForBusiness,
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
  deleteBooking,
  editBooking,
  editBookingPayload,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';

interface SentEmail {
  to: string;
  subject: string;
  template: string;
  context: Record<string, unknown>;
}

/**
 * Customer emails go out from the booking.customer.notification worker after
 * the request has returned, so every assertion waits for the mocked send.
 * BullMQ runs the jobs in order, so "no email" is checked by waiting for a
 * later email that should be sent.
 */
describe('Customer booking emails', () => {
  const ctx = setupBookingTestContext();

  const sentTo = (to: string): SentEmail[] =>
    ctx.sentEmails.mock.calls
      .map(([email]) => email as SentEmail)
      .filter((email) => email.to === to);

  async function world(switches: Partial<BusinessCustomerNotifications> = {}) {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    // Standard users can't delete bookings
    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    const ownerToken = await tokenForRole(
      ctx,
      'Business Owner',
      businessId,
      owner.id,
    );

    const business = await ctx.db
      .selectFrom('businesses')
      .select('customer_notifications')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({
        customer_notifications: {
          ...business.customer_notifications,
          ...switches,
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
      ownerToken,
      customerEmail: customer.email!,
    };
  }

  async function book(
    w: Awaited<ReturnType<typeof world>>,
    start: string,
    end: string,
    status: BookingStatus = 'confirmed',
  ) {
    const payload = registerBookingPayload(
      w.businessId,
      w.serviceId,
      w.userId,
      w.customerId,
      { bookingStartTime: start, bookingEndTime: end, status },
    );
    const created = await createBooking(ctx, payload, w.token);
    return { ...created, payload };
  }

  it('emails a confirmation, a change and a cancellation to the customer', async () => {
    const w = await world();
    const booking = await book(
      w,
      '2026-10-01T09:00:00.000Z',
      '2026-10-01T09:30:00.000Z',
    );

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail)[0]).toMatchObject({
      template: 'booking-confirmation',
      subject: `Your booking is confirmed — ${booking.bookingId}`,
    });

    const edited = await editBooking(
      ctx,
      booking.id,
      editBookingPayload({
        bookingStartTime: '2026-10-01T11:00:00.000Z',
        bookingEndTime: '2026-10-01T11:30:00.000Z',
        serviceId: w.serviceId,
        customerId: w.customerId,
        userId: w.userId,
      }),
      w.token,
    );
    expect(edited.status).toBe(200);

    await waitFor(() => sentTo(w.customerEmail).length === 2);
    expect(sentTo(w.customerEmail)[1]).toMatchObject({
      template: 'booking-customer-update',
      subject: `Your booking has changed — ${booking.bookingId}`,
      context: { isCancelled: false, bookingRef: booking.bookingId },
    });
    expect(sentTo(w.customerEmail)[1].context.previousTimeRange).not.toBe('');

    const deleted = await deleteBooking(ctx, booking.id, w.ownerToken);
    expect(deleted.status).toBe(200);

    await waitFor(() => sentTo(w.customerEmail).length === 3);
    expect(sentTo(w.customerEmail)[2]).toMatchObject({
      template: 'booking-customer-update',
      subject: `Your booking has been cancelled — ${booking.bookingId}`,
      context: { isCancelled: true },
    });
  });

  it('emails a cancellation when staff set the status to cancelled, unless told not to', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const cancel = async (date: string, notifyCustomer?: boolean) => {
      const booking = await book(
        w,
        `${date}T09:00:00.000Z`,
        `${date}T09:30:00.000Z`,
      );
      const edited = await editBooking(
        ctx,
        booking.id,
        {
          ...editBookingPayload(
            {
              bookingStartTime: booking.payload.bookingStartTime,
              bookingEndTime: booking.payload.bookingEndTime,
              serviceId: w.serviceId,
              customerId: w.customerId,
              userId: w.userId,
            },
            { status: 'cancelled' },
          ),
          ...(notifyCustomer === undefined ? {} : { notifyCustomer }),
        },
        w.token,
      );
      expect(edited.status).toBe(200);
      return booking;
    };

    const silent = await cancel('2026-10-05', false);
    const announced = await cancel('2026-10-06');

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail)[0]).toMatchObject({
      template: 'booking-customer-update',
      subject: `Your booking has been cancelled — ${announced.bookingId}`,
      context: { isCancelled: true, bookingRef: announced.bookingId },
    });

    // both are kept as cancelled, not deleted
    const rows = await ctx.db
      .selectFrom('bookings')
      .select(['status', 'is_deleted'])
      .where('id', 'in', [silent.id, announced.id])
      .execute();
    expect(rows).toEqual([
      { status: 'cancelled', is_deleted: false },
      { status: 'cancelled', is_deleted: false },
    ]);
  });

  it('confirms a booking made without a status, since it is confirmed', async () => {
    const w = await world();
    const created = await createBooking(
      ctx,
      registerBookingPayload(
        w.businessId,
        w.serviceId,
        w.userId,
        w.customerId,
        {
          bookingStartTime: '2026-10-20T09:00:00.000Z',
          bookingEndTime: '2026-10-20T09:30:00.000Z',
        },
      ),
      w.token,
    );

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail)[0]).toMatchObject({
      template: 'booking-confirmation',
      subject: `Your booking is confirmed — ${created.bookingId}`,
    });

    const row = await ctx.db
      .selectFrom('bookings')
      .select('status')
      .where('id', '=', created.id)
      .executeTakeFirstOrThrow();
    expect(row.status).toBe('confirmed');
  });

  it('confirms a pending booking to the customer once staff confirm it, unless told not to', async () => {
    const w = await world();
    const confirm = async (date: string, notifyCustomer?: boolean) => {
      const booking = await book(
        w,
        `${date}T09:00:00.000Z`,
        `${date}T09:30:00.000Z`,
        'pending',
      );
      const edited = await editBooking(
        ctx,
        booking.id,
        {
          ...editBookingPayload(
            {
              bookingStartTime: booking.payload.bookingStartTime,
              bookingEndTime: booking.payload.bookingEndTime,
              serviceId: w.serviceId,
              customerId: w.customerId,
              userId: w.userId,
            },
            { status: 'confirmed' },
          ),
          ...(notifyCustomer === undefined ? {} : { notifyCustomer }),
        },
        w.token,
      );
      expect(edited.status).toBe(200);
      return booking;
    };

    await confirm('2026-10-21', false);
    const announced = await confirm('2026-10-22');

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking is confirmed — ${announced.bookingId}`,
    ]); // nothing when each was made as pending, and nothing for the one told not to
  });

  it('sends no confirmation when Confirmations is off', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const booking = await book(
      w,
      '2026-10-02T09:00:00.000Z',
      '2026-10-02T09:30:00.000Z',
    );

    await deleteBooking(ctx, booking.id, w.ownerToken);

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking has been cancelled — ${booking.bookingId}`,
    ]);
  });

  it('sends no change email when Changes is off, or when only the notes change', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const booking = await book(
      w,
      '2026-10-03T09:00:00.000Z',
      '2026-10-03T09:30:00.000Z',
    );
    const unchangedTimes = {
      bookingStartTime: booking.payload.bookingStartTime,
      bookingEndTime: booking.payload.bookingEndTime,
      serviceId: w.serviceId,
      customerId: w.customerId,
      userId: w.userId,
    };

    // notes only: nothing the customer sees changed
    await editBooking(
      ctx,
      booking.id,
      editBookingPayload(unchangedTimes, { notes: 'Bring a towel' }),
      w.token,
    );

    // rescheduled, but with Changes switched off
    const business = await ctx.db
      .selectFrom('businesses')
      .select('customer_notifications')
      .where('id', '=', w.businessId)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({
        customer_notifications: {
          ...business.customer_notifications,
          notifyBookingChanges: false,
        },
      })
      .where('id', '=', w.businessId)
      .execute();
    await editBooking(
      ctx,
      booking.id,
      editBookingPayload({
        ...unchangedTimes,
        bookingStartTime: '2026-10-03T12:00:00.000Z',
        bookingEndTime: '2026-10-03T12:30:00.000Z',
      }),
      w.token,
    );

    await deleteBooking(ctx, booking.id, w.ownerToken);

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.template)).toEqual([
      'booking-customer-update',
    ]);
    expect(sentTo(w.customerEmail)[0].context.isCancelled).toBe(true);
  });

  it('sends no change email when the edit opts out with notifyCustomer: false', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const booking = await book(
      w,
      '2026-10-06T09:00:00.000Z',
      '2026-10-06T09:30:00.000Z',
    );
    const base = {
      bookingStartTime: booking.payload.bookingStartTime,
      bookingEndTime: booking.payload.bookingEndTime,
      serviceId: w.serviceId,
      customerId: w.customerId,
      userId: w.userId,
    };

    const rescheduled = await editBooking(
      ctx,
      booking.id,
      {
        ...editBookingPayload(base, {
          bookingStartTime: '2026-10-06T12:00:00.000Z',
          bookingEndTime: '2026-10-06T12:30:00.000Z',
        }),
        notifyCustomer: false,
      },
      w.token,
    );
    expect(rescheduled.status).toBe(200);

    await deleteBooking(ctx, booking.id, w.ownerToken);

    // only the cancellation, which comes after the edit in the same queue
    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.context.isCancelled)).toEqual([
      true,
    ]);
  });

  it('rejects a notifyCustomer that is not a boolean', async () => {
    const w = await world();
    const booking = await book(
      w,
      '2026-10-07T09:00:00.000Z',
      '2026-10-07T09:30:00.000Z',
    );

    const res = await editBooking(
      ctx,
      booking.id,
      {
        ...editBookingPayload({
          bookingStartTime: booking.payload.bookingStartTime,
          bookingEndTime: booking.payload.bookingEndTime,
          serviceId: w.serviceId,
          customerId: w.customerId,
          userId: w.userId,
        }),
        notifyCustomer: 'no',
      },
      w.token,
    );

    expect(res.status).toBe(400);
  });

  it('sends no cancellation when Cancellations is off', async () => {
    const w = await world({ notifyBookingCancellations: false });
    const booking = await book(
      w,
      '2026-10-04T09:00:00.000Z',
      '2026-10-04T09:30:00.000Z',
    );
    await waitFor(() => sentTo(w.customerEmail).length === 1);

    await deleteBooking(ctx, booking.id, w.ownerToken);

    // a second confirmed booking is the next job after the cancellation
    const next = await book(
      w,
      '2026-10-05T09:00:00.000Z',
      '2026-10-05T09:30:00.000Z',
    );
    await waitFor(() => sentTo(w.customerEmail).length === 2);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking is confirmed — ${booking.bookingId}`,
      `Your booking is confirmed — ${next.bookingId}`,
    ]);
  });
});
