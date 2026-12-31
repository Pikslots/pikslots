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

  // Bookings are dated from a month ahead: the customer isn't emailed about one that has started.
  const FIRST_DAY = Date.now() + 30 * 86_400_000;
  /** The UTC date `n` days into that month, e.g. "2027-01-31". */
  const day = (n: number): string =>
    new Date(FIRST_DAY + n * 86_400_000).toISOString().slice(0, 10);
  /** A UTC time on that day, e.g. at(1, '09:00'). */
  const at = (n: number, time: string): string => `${day(n)}T${time}:00.000Z`;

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
    const booking = await book(w, at(1, '09:00'), at(1, '09:30'));

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail)[0]).toMatchObject({
      template: 'booking-confirmation',
      subject: `Your booking is confirmed — ${booking.bookingId}`,
    });

    const edited = await editBooking(
      ctx,
      booking.id,
      editBookingPayload({
        bookingStartTime: at(1, '11:00'),
        bookingEndTime: at(1, '11:30'),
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

    const silent = await cancel(day(5), false);
    const announced = await cancel(day(6));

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
          bookingStartTime: at(20, '09:00'),
          bookingEndTime: at(20, '09:30'),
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

    await confirm(day(21), false);
    const announced = await confirm(day(22));

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking is confirmed — ${announced.bookingId}`,
    ]); // nothing when each was made as pending, and nothing for the one told not to
  });

  it('sends no confirmation when Confirmations is off', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const booking = await book(w, at(2, '09:00'), at(2, '09:30'));

    await deleteBooking(ctx, booking.id, w.ownerToken);

    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking has been cancelled — ${booking.bookingId}`,
    ]);
  });

  it('sends no change email when Changes is off, or when only the notes change', async () => {
    const w = await world({ notifyBookingConfirmation: false });
    const booking = await book(w, at(3, '09:00'), at(3, '09:30'));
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
        bookingStartTime: at(3, '12:00'),
        bookingEndTime: at(3, '12:30'),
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
    const booking = await book(w, at(6, '09:00'), at(6, '09:30'));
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
          bookingStartTime: at(6, '12:00'),
          bookingEndTime: at(6, '12:30'),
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
    const booking = await book(w, at(7, '09:00'), at(7, '09:30'));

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
    const booking = await book(w, at(4, '09:00'), at(4, '09:30'));
    await waitFor(() => sentTo(w.customerEmail).length === 1);

    await deleteBooking(ctx, booking.id, w.ownerToken);

    // a second confirmed booking is the next job after the cancellation
    const next = await book(w, at(5, '09:00'), at(5, '09:30'));
    await waitFor(() => sentTo(w.customerEmail).length === 2);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking is confirmed — ${booking.bookingId}`,
      `Your booking is confirmed — ${next.bookingId}`,
    ]);
  });

  it('sends nothing about a booking entered or deleted after it started', async () => {
    const w = await world();
    const yesterday = new Date(Date.now() - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const past = await book(
      w,
      `${yesterday}T09:00:00.000Z`,
      `${yesterday}T09:30:00.000Z`,
    );
    const deleted = await deleteBooking(ctx, past.id, w.ownerToken);
    expect(deleted.status).toBe(200);

    // an upcoming booking is the next job after those two
    const next = await book(w, at(8, '09:00'), at(8, '09:30'));
    await waitFor(() => sentTo(w.customerEmail).length === 1);
    expect(sentTo(w.customerEmail).map((e) => e.subject)).toEqual([
      `Your booking is confirmed — ${next.bookingId}`,
    ]);
  });
});
