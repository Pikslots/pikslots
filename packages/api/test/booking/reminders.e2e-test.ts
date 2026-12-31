import type { BookingStatus } from '@pikslots/shared';

import { waitFor } from '../common/wait-for';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createBooking,
  createCustomerForBusiness,
  createOwningBusiness,
  deleteBooking,
  createServiceForBusiness,
  createStaffUser,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';
import { createCustomer } from '../customer/support/customer-fixtures';
import { BookingReminderScheduler } from '../../src/modules/booking/schedulers/booking.reminder.scheduler';

const MINUTE = 60_000;

interface SentEmail {
  to: string;
  subject: string;
  template: string;
  context: Record<string, unknown>;
}

/**
 * The booking reminder task against real Postgres. Every API instance runs
 * it each minute, so the same scan arrives several times at once; a booking
 * must still be reminded once.
 *
 * Team members here are reminded 10 minutes before, the fixture's setting. A
 * business reminds its customers and team 24 hours before unless a test sets
 * another time, so bookings a few minutes away get neither email.
 */
describe('Appointment reminders', () => {
  const ctx = setupBookingTestContext();

  let businessId: string;
  let ownerToken: string;
  let serviceId: string;
  let customerId: string;

  const scan = () =>
    ctx.app.get(BookingReminderScheduler).scanUpcomingBookings();

  /** A confirmed booking for a new team member, starting `minutes` from now. */
  async function bookingStartingIn(
    minutes: number,
    status: BookingStatus = 'confirmed',
  ) {
    const staff = await createStaffUser(ctx, businessId, 'Standard');
    const start = new Date(Date.now() + minutes * MINUTE);
    const booking = await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staff.id, customerId, {
        bookingStartTime: start.toISOString(),
        bookingEndTime: new Date(start.getTime() + 30 * MINUTE).toISOString(),
        status,
      }),
      ownerToken,
    );
    return { bookingId: booking.id, staffId: staff.id };
  }

  async function remindersFor(staffId: string): Promise<number> {
    const rows = await ctx.db
      .selectFrom('notifications')
      .select('id')
      .where('user_id', '=', staffId)
      .where('title', '=', 'Upcoming appointment')
      .execute();
    return rows.length;
  }

  const moveBooking = (bookingId: string, minutesFromNow: number) =>
    ctx.db
      .updateTable('bookings')
      .set({
        booking_start_time: new Date(Date.now() + minutesFromNow * MINUTE),
      })
      .where('id', '=', bookingId)
      .execute();

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    ownerToken = await tokenForRole(
      ctx,
      'Business Owner',
      businessId,
      owner.id,
    );
    serviceId = await createServiceForBusiness(ctx, businessId);
    customerId = (await createCustomer(ctx, businessId)).id;
  });

  /** The reminder emails sent for one booking. */
  const reminderEmails = (bookingRef: string): SentEmail[] =>
    ctx.sentEmails.mock.calls
      .map(([email]) => email as SentEmail)
      .filter(
        (email) =>
          email.context.bookingRef === bookingRef &&
          (email.template === 'booking-reminder' ||
            email.subject.startsWith('Upcoming booking')),
      );

  /**
   * A business that reminds customers and team members 2 hours before, with a
   * confirmed booking starting `minutes` from now.
   */
  async function businessRemindingTwoHoursBefore(
    minutes: number,
    reminder: { active?: boolean; type?: 'email' | 'sms' } = {},
  ) {
    const id = await createOwningBusiness(ctx);
    const business = await ctx.db
      .selectFrom('businesses')
      .select(['customer_notifications', 'team_notifications'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    const bookingRemindersTime = {
      active: true,
      type: 'email' as const,
      unit: 'hours' as const,
      value: 2,
      ...reminder,
    };
    await ctx.db
      .updateTable('businesses')
      .set({
        customer_notifications: {
          ...business.customer_notifications,
          bookingRemindersTime,
        },
        team_notifications: {
          ...business.team_notifications,
          bookingRemindersTime,
        },
      })
      .where('id', '=', id)
      .execute();

    const owner = await createStaffUser(ctx, id, 'Business Owner');
    const token = await tokenForRole(ctx, 'Business Owner', id, owner.id);
    const staff = await createStaffUser(ctx, id, 'Standard');
    const customer = await createCustomerForBusiness(ctx, id);
    const { email: customerEmail } = await ctx.db
      .selectFrom('customers')
      .select('email')
      .where('id', '=', customer)
      .executeTakeFirstOrThrow();

    const start = new Date(Date.now() + minutes * MINUTE);
    const booking = await createBooking(
      ctx,
      registerBookingPayload(
        id,
        await createServiceForBusiness(ctx, id),
        staff.id,
        customer,
        {
          bookingStartTime: start.toISOString(),
          bookingEndTime: new Date(start.getTime() + 30 * MINUTE).toISOString(),
          status: 'confirmed',
        },
      ),
      token,
    );

    return {
      bookingId: booking.id,
      bookingRef: booking.bookingId,
      staffEmail: staff.email,
      customerEmail: customerEmail!,
      token,
    };
  }

  describe('to the team member, in the app', () => {
    it('reminds once when several instances scan at the same moment', async () => {
      const { staffId } = await bookingStartingIn(9.5);

      await Promise.all([scan(), scan(), scan(), scan()]);

      expect(await remindersFor(staffId)).toBe(1);
    });

    it('does not remind again when a later scan covers the same booking', async () => {
      const { staffId } = await bookingStartingIn(9.5);

      await scan();
      await scan();

      expect(await remindersFor(staffId)).toBe(1);
    });

    it('reminds again after the booking is moved to another time', async () => {
      const { bookingId, staffId } = await bookingStartingIn(9.5);
      await scan();
      await moveBooking(bookingId, 9.2);

      await scan();

      expect(await remindersFor(staffId)).toBe(2);
    });

    it('leaves a booking that is not due yet, or not confirmed, alone and unclaimed', async () => {
      const later = await bookingStartingIn(30);
      const cancelled = await bookingStartingIn(9.5, 'cancelled');

      await scan();

      expect(await remindersFor(later.staffId)).toBe(0);
      expect(await remindersFor(cancelled.staffId)).toBe(0);
      const rows = await ctx.db
        .selectFrom('bookings')
        .select('reminded_for')
        .where('id', 'in', [later.bookingId, cancelled.bookingId])
        .execute();
      expect(rows.map((row) => row.reminded_for)).toEqual([null, null]);
    });

    it('reminds at the time the team member chose', async () => {
      const early = await bookingStartingIn(29.5);
      const stillTen = await bookingStartingIn(29.5);
      await ctx.db
        .updateTable('users')
        .set({ reminder_mins_before: 30 })
        .where('id', '=', early.staffId)
        .execute();

      await scan();

      expect(await remindersFor(early.staffId)).toBe(1);
      expect(await remindersFor(stillTen.staffId)).toBe(0);
    });

    it('does not remind a team member who turned reminders off', async () => {
      const { staffId } = await bookingStartingIn(9.5);
      await ctx.db
        .updateTable('users')
        .set({ reminder_enabled: false })
        .where('id', '=', staffId)
        .execute();

      await scan();

      expect(await remindersFor(staffId)).toBe(0);
    });

    it('does not remind for a booking made after its reminder time has long passed', async () => {
      const { staffId } = await bookingStartingIn(20);
      await ctx.db
        .updateTable('users')
        .set({ reminder_mins_before: 60 })
        .where('id', '=', staffId)
        .execute();

      await scan();

      expect(await remindersFor(staffId)).toBe(0);
    });
  });

  describe('by email, at the time the business set', () => {
    it('emails the customer and the assigned team member once each', async () => {
      const b = await businessRemindingTwoHoursBefore(119.5);

      await Promise.all([scan(), scan(), scan()]);
      await waitFor(() => reminderEmails(b.bookingRef).length >= 2);
      await scan();

      // BullMQ runs jobs in order: once a later booking's emails are out, a
      // second email for this one would have been sent too
      const later = await businessRemindingTwoHoursBefore(119.5);
      await scan();
      await waitFor(() => reminderEmails(later.bookingRef).length >= 2);

      const emails = reminderEmails(b.bookingRef);
      expect(emails).toHaveLength(2);
      const toCustomer = emails.find((e) => e.to === b.customerEmail);
      const toStaff = emails.find((e) => e.to === b.staffEmail);
      expect(toCustomer?.template).toBe('booking-reminder');
      expect(toCustomer?.subject).toContain('Reminder');
      expect(toStaff?.template).toBe('booking-team-notification');
    });

    it('sends nothing before the reminder time, when the reminder is off, set to SMS, or the booking is cancelled', async () => {
      const notDue = await businessRemindingTwoHoursBefore(150);
      const off = await businessRemindingTwoHoursBefore(119.5, {
        active: false,
      });
      const sms = await businessRemindingTwoHoursBefore(119.5, { type: 'sms' });
      const cancelled = await businessRemindingTwoHoursBefore(119.5);
      const deleted = await deleteBooking(
        ctx,
        cancelled.bookingId,
        cancelled.token,
      );
      expect(deleted.status).toBe(200);

      await scan();

      const sent = await businessRemindingTwoHoursBefore(119.5);
      await scan();
      await waitFor(() => reminderEmails(sent.bookingRef).length >= 2);

      for (const b of [notDue, off, sms, cancelled])
        expect(reminderEmails(b.bookingRef)).toHaveLength(0);
    });

    it('emails again after the booking is moved to another time', async () => {
      const b = await businessRemindingTwoHoursBefore(119.5);
      await scan();
      await waitFor(() => reminderEmails(b.bookingRef).length >= 2);
      await moveBooking(b.bookingId, 119.2);

      await scan();

      await waitFor(() => reminderEmails(b.bookingRef).length >= 4);
    });
  });
});
