import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import {
  hoursFromNow,
  useCustomerManageBookingTestModule,
} from './customer.manage.booking.test.helpers';

describe('CustomerCancelBooking', () => {
  const ctx = useCustomerManageBookingTestModule();

  it('cancels with the emailed code and tells the team and the customer', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'cancel' });

    const result = await ctx.cancel.execute({
      token,
      code: ctx.lastEmailedCode(),
    });

    expect(result.ok).toBe(true);
    const stored = BOOKING_TEST_DATA.find((b) => b.id === booking.id);
    expect(stored?.isDeleted).toBe(true);
    expect(stored?.deletedBy).toBe('customer-1');
    expect(ctx.teamQueue.add).toHaveBeenCalledWith(
      'booking_cancelled',
      expect.objectContaining({ actorUserId: null }),
    );
    expect(ctx.customerQueue.add).toHaveBeenCalledWith(
      'booking_cancelled',
      expect.anything(),
    );
  });

  it('refuses a wrong code and keeps the booking', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'cancel' });
    const wrong = ctx.lastEmailedCode() === '000000' ? '111111' : '000000';

    const result = await ctx.cancel.execute({ token, code: wrong });

    expect(!result.ok && result.error.kind).toBe(
      'customer_manage_booking_code_invalid',
    );
    expect(BOOKING_TEST_DATA.find((b) => b.id === booking.id)?.isDeleted).toBe(
      false,
    );
  });

  it('does not accept a reschedule code', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'reschedule' });

    const result = await ctx.cancel.execute({
      token,
      code: ctx.lastEmailedCode(),
    });

    expect(!result.ok && result.error.kind).toBe(
      'customer_manage_booking_code_invalid',
    );
  });

  it('works only once: the link expires with the booking', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'cancel' });
    const code = ctx.lastEmailedCode();
    await ctx.cancel.execute({ token, code });

    const again = await ctx.cancel.execute({ token, code });
    expect(again.ok).toBe(false);
    if (!again.ok)
      expect(again.error).toMatchObject({
        kind: 'customer_manage_booking_link_invalid',
        reason: 'expired',
      });
  });

  it('throws the code away after five wrong guesses', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'cancel' });
    const code = ctx.lastEmailedCode();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++)
      await ctx.codes.consume(booking.id, 'cancel', wrong);

    const result = await ctx.cancel.execute({ token, code });
    expect(!result.ok && result.error.kind).toBe(
      'customer_manage_booking_code_invalid',
    );
  });

  it('refuses once the cancellation policy cutoff has passed, even with a valid code', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(5));
    await ctx.requestCode.execute({ token, action: 'cancel' });
    const code = ctx.lastEmailedCode();
    ctx.settings({ cancellationPolicy: { unit: 'hours', value: 24 } });

    const result = await ctx.cancel.execute({
      token,
      code,
    });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({
        kind: 'customer_manage_booking_not_allowed',
        reason: 'too_late',
      });
    const stored = BOOKING_TEST_DATA.find((b) => b.id === booking.id);
    expect(stored?.isDeleted).toBe(false);
  });
});
