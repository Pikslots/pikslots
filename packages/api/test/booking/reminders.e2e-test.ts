import { setupBookingTestContext } from './support/booking-test-context';
import {
  createBooking,
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
  registerBookingPayload,
  tokenForRole,
} from './support/booking-fixtures';
import { createCustomer } from '../customer/support/customer-fixtures';
import { BookingReminderScheduler } from '../../src/modules/booking/schedulers/booking.reminder.scheduler';

const MINUTE = 60_000;

/**
 * The appointment reminder task against real Postgres. Every API instance runs
 * it each minute, so the same scan arrives several times at once; a booking
 * must still be reminded once.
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
  async function bookingStartingIn(minutes: number, label = 'Confirmed') {
    const staff = await createStaffUser(ctx, businessId, 'Standard');
    const start = new Date(Date.now() + minutes * MINUTE);
    const booking = await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staff.id, customerId, {
        bookingStartTime: start.toISOString(),
        bookingEndTime: new Date(start.getTime() + 30 * MINUTE).toISOString(),
        label,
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

  it('reminds once when several instances scan at the same moment', async () => {
    const { staffId } = await bookingStartingIn(10.5);

    await Promise.all([scan(), scan(), scan(), scan()]);

    expect(await remindersFor(staffId)).toBe(1);
  });

  it('does not remind again when a later scan covers the same booking', async () => {
    const { staffId } = await bookingStartingIn(10.5);

    await scan();
    await scan();

    expect(await remindersFor(staffId)).toBe(1);
  });

  it('reminds again after the booking is moved to another time', async () => {
    const { bookingId, staffId } = await bookingStartingIn(10.5);
    await scan();
    await moveBooking(bookingId, 10.2);

    await scan();

    expect(await remindersFor(staffId)).toBe(2);
  });

  it('leaves a booking outside the window, or not confirmed, alone and unclaimed', async () => {
    const later = await bookingStartingIn(30);
    const cancelled = await bookingStartingIn(10.5, 'Cancelled');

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
});
