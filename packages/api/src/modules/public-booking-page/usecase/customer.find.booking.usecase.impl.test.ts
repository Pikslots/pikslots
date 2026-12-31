import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import {
  hoursFromNow,
  useCustomerManageBookingTestModule,
} from './customer.manage.booking.test.helpers';

describe('CustomerFindBooking', () => {
  const ctx = useCustomerManageBookingTestModule();

  it('shows the booking and offers both actions', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    const result = await ctx.find.execute({ token });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.bookingRef).toBe('BKMANAGE1');
    expect(result.value.maskedEmail).toBe('al***@example.com');
    expect(result.value.timeZone).toBe('America/Chicago');
    expect(result.value.reschedule).toEqual({
      allowed: true,
      blockedReason: null,
    });
    expect(result.value.cancel.allowed).toBe(true);
    expect(result.value.status).toBe('confirmed');
  });

  it('still shows a booking the team cancelled, with neither action offered', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    const index = BOOKING_TEST_DATA.findIndex((b) => b.id === booking.id);
    BOOKING_TEST_DATA[index] = booking.cancel('user-owner-1');

    const result = await ctx.find.execute({ token });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.status).toBe('cancelled');
    expect(result.value.reschedule).toEqual({
      allowed: false,
      blockedReason: 'cancelled',
    });
    expect(result.value.cancel).toEqual({
      allowed: false,
      blockedReason: 'cancelled',
    });
  });

  it('sends no code for a cancelled booking', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    const index = BOOKING_TEST_DATA.findIndex((b) => b.id === booking.id);
    BOOKING_TEST_DATA[index] = booking.cancel('user-owner-1');

    const result = await ctx.requestCode.execute({
      token,
      action: 'reschedule',
    });

    expect(!result.ok && result.error).toMatchObject({
      kind: 'customer_manage_booking_not_allowed',
      reason: 'cancelled',
    });
  });

  it('marks an action the business switched off', async () => {
    ctx.settings({ allowRescheduling: false });
    const { token } = ctx.seed(hoursFromNow(48));
    const result = await ctx.find.execute({ token });

    expect(result.ok && result.value.reschedule.blockedReason).toBe('disabled');
    expect(result.ok && result.value.cancel.allowed).toBe(true);
  });

  it('marks both actions too late inside the cancellation policy', async () => {
    ctx.settings({ cancellationPolicy: { unit: 'hours', value: 24 } });
    const { token } = ctx.seed(hoursFromNow(3));
    const result = await ctx.find.execute({ token });

    expect(result.ok && result.value.cancel.blockedReason).toBe('too_late');
    expect(result.ok && result.value.reschedule.blockedReason).toBe('too_late');
  });

  it('treats a link for an older time as expired', async () => {
    const { booking } = ctx.seed(hoursFromNow(48));
    const stale = ctx.tokens.sign({
      bookingId: booking.id,
      businessId: booking.businessId,
      bookingStartTime: hoursFromNow(72),
      bookingEndTime: hoursFromNow(73),
    });
    const result = await ctx.find.execute({ token: stale });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({
        kind: 'customer_manage_booking_link_invalid',
        reason: 'expired',
      });
  });

  it('refuses a tampered token', async () => {
    const result = await ctx.find.execute({ token: 'not-a-token' });
    expect(!result.ok && result.error.kind).toBe(
      'customer_manage_booking_link_invalid',
    );
  });
});
