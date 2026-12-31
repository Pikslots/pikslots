import { EMAIL_JOBS } from '../../../shared/queue/jobs';
import {
  hoursFromNow,
  useCustomerManageBookingTestModule,
} from './customer.manage.booking.test.helpers';

describe('CustomerRequestBookingCode', () => {
  const ctx = useCustomerManageBookingTestModule();

  it("queues a code email to the customer's address", async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    const result = await ctx.requestCode.execute({ token, action: 'cancel' });

    expect(result).toEqual({
      ok: true,
      value: { maskedEmail: 'al***@example.com' },
    });
    expect(ctx.emailQueue.add).toHaveBeenCalledWith(
      EMAIL_JOBS.SEND,
      expect.objectContaining({
        to: 'alice.walker@example.com',
        template: 'otp',
      }),
    );
    expect(ctx.lastEmailedCode()).toMatch(/^\d{6}$/);
  });

  it('waits a minute before sending another code', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'cancel' });
    const again = await ctx.requestCode.execute({
      token,
      action: 'reschedule',
    });

    expect(!again.ok && again.error.kind).toBe(
      'customer_manage_booking_code_too_soon',
    );
    expect(ctx.emailQueue.add).toHaveBeenCalledTimes(1);
  });

  it('sends nothing for an action the business switched off', async () => {
    ctx.settings({ allowCancellations: false });
    const { token } = ctx.seed(hoursFromNow(48));
    const result = await ctx.requestCode.execute({ token, action: 'cancel' });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({
        kind: 'customer_manage_booking_not_allowed',
        reason: 'disabled',
      });
    expect(ctx.emailQueue.add).not.toHaveBeenCalled();
  });
});
