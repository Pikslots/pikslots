import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import {
  hoursFromNow,
  futureBooking,
  useCustomerManageBookingTestModule,
} from './customer.manage.booking.test.helpers';

describe('CustomerRescheduleBooking', () => {
  const ctx = useCustomerManageBookingTestModule();

  it('moves the booking, keeps its reference and returns a new link', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const newStart = hoursFromNow(72);

    const result = await ctx.reschedule.execute({
      token,
      code: ctx.lastEmailedCode(),
      bookingStartTime: newStart,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.bookingId).toBe('BKMANAGE1');
    expect(result.value.booking.bookingStartTime).toBe(newStart);
    expect(result.value.booking.bookingEndTime).toBe(
      new Date(Date.parse(newStart) + 30 * 60_000).toISOString(),
    );
    expect(result.value.booking.updatedBy).toBe('customer-1');
    const [jobName, job] = ctx.customerQueue.add.mock.calls[0] as [
      string,
      { actor?: string; previous?: { bookingStartTime: string } },
    ];
    expect(jobName).toBe('booking_updated');
    expect(job.actor).toBe('customer'); // their email says they did it, not the business
    expect(job.previous?.bookingStartTime).toBe(booking.bookingStartTime);

    // the old link now points at an old time; the new one works
    const old = await ctx.find.execute({ token });
    expect(!old.ok && old.error.kind).toBe(
      'customer_manage_booking_link_invalid',
    );
    const fresh = await ctx.find.execute({ token: result.value.token });
    expect(fresh.ok).toBe(true);
  });

  it('refuses a time outside the scheduling window without using the code', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const code = ctx.lastEmailedCode();

    const tooFar = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(24 * 60),
    });
    expect(!tooFar.ok && tooFar.error.kind).toBe(
      'customer_manage_booking_time_unavailable',
    );

    const fine = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(72),
    });
    expect(fine.ok).toBe(true);
  });

  it('refuses a time that is not a free slot, without using the code', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const code = ctx.lastEmailedCode();
    ctx.slots.free = false;

    const off = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(72),
    });
    expect(!off.ok && off.error.kind).toBe(
      'customer_manage_booking_time_unavailable',
    );

    ctx.slots.free = true;
    const fine = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(72),
    });
    expect(fine.ok).toBe(true);
  });

  it('refuses a time the cancellation policy would no longer let them change', async () => {
    ctx.settings({ cancellationPolicy: { unit: 'days', value: 2 } });
    const { token } = ctx.seed(hoursFromNow(96));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const code = ctx.lastEmailedCode();

    const tooSoon = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(24),
    });
    expect(!tooSoon.ok && tooSoon.error.kind).toBe(
      'customer_manage_booking_time_unavailable',
    );

    const fine = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(72),
    });
    expect(fine.ok).toBe(true);
  });

  it("asks for a slot of the booking's length, leaving out its own time", async () => {
    const { booking, token } = ctx.seed(hoursFromNow(48));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const check = jest.spyOn(ctx.slots, 'isFreeSlot');
    const newStart = hoursFromNow(72);

    await ctx.reschedule.execute({
      token,
      code: ctx.lastEmailedCode(),
      bookingStartTime: newStart,
    });

    expect(check).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: booking.userId,
        startTime: newStart,
        durationInMins: booking.serviceSnapshot.durationInMins,
        ignore: {
          startTime: booking.bookingStartTime,
          endTime: booking.bookingEndTime,
        },
      }),
    );
  });

  it('refuses a time already taken', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    const taken = futureBooking(hoursFromNow(72), 'booking-manage-2');
    BOOKING_TEST_DATA.push(taken);
    await ctx.requestCode.execute({ token, action: 'reschedule' });

    const result = await ctx.reschedule.execute({
      token,
      code: ctx.lastEmailedCode(),
      bookingStartTime: taken.bookingStartTime,
    });
    expect(!result.ok && result.error.kind).toBe('booking_conflict');
  });

  it('allows a time only another team member is booked at', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    const other = futureBooking(hoursFromNow(72), 'booking-manage-2');
    BOOKING_TEST_DATA.push(
      other.update({
        bookingStartTime: other.bookingStartTime,
        bookingEndTime: other.bookingEndTime,
        serviceId: other.serviceId,
        customerId: other.customerId,
        userId: 'user-enhanced-1',
        updatedBy: 'user-enhanced-1',
      }),
    );
    await ctx.requestCode.execute({ token, action: 'reschedule' });

    const result = await ctx.reschedule.execute({
      token,
      code: ctx.lastEmailedCode(),
      bookingStartTime: other.bookingStartTime,
    });
    expect(result.ok).toBe(true);
  });

  it('refuses when the business does not offer rescheduling', async () => {
    const { token } = ctx.seed(hoursFromNow(48));
    ctx.settings({ allowRescheduling: false });

    const result = await ctx.reschedule.execute({
      token,
      code: '123456',
      bookingStartTime: hoursFromNow(72),
    });
    expect(!result.ok && result.error.kind).toBe(
      'customer_manage_booking_not_allowed',
    );
  });

  it('refuses once the cancellation policy cutoff has passed, even with a valid code', async () => {
    const { booking, token } = ctx.seed(hoursFromNow(5));
    await ctx.requestCode.execute({ token, action: 'reschedule' });
    const code = ctx.lastEmailedCode();
    ctx.settings({ cancellationPolicy: { unit: 'hours', value: 24 } });

    const result = await ctx.reschedule.execute({
      token,
      code,
      bookingStartTime: hoursFromNow(72),
    });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({
        kind: 'customer_manage_booking_not_allowed',
        reason: 'too_late',
      });
    const stored = BOOKING_TEST_DATA.find((b) => b.id === booking.id);
    expect(stored?.bookingStartTime).toBe(booking.bookingStartTime);
  });
});
