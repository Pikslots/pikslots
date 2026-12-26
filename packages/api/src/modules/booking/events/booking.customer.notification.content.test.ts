import { buildCustomerManageBookingNote } from './booking.customer.notification.content';

describe('buildCustomerManageBookingNote', () => {
  const note = (
    overrides: Partial<
      Parameters<typeof buildCustomerManageBookingNote>[0]
    > = {},
  ) =>
    buildCustomerManageBookingNote({
      bookingStartTime: '2026-12-23T04:00:00.000Z', // 9:00 AM in Karachi
      setup: { allowRescheduling: true, allowCancellations: true },
      cancellationPolicy: { unit: 'hours', value: 24 },
      businessName: 'Acme Salon',
      timeZone: 'Asia/Karachi',
      now: new Date('2026-12-20T00:00:00.000Z'),
      ...overrides,
    });

  it('gives the cutoff in the business time zone', () => {
    expect(note()).toBe(
      'You can reschedule or cancel online until 2026-12-22, 9:00 AM, using the button above.',
    );
  });

  it("uses the business's date when it differs from the UTC date", () => {
    expect(note({ timeZone: 'America/New_York' })).toContain(
      'until 2026-12-21, 11:00 PM',
    );
  });

  it.each([null, { unit: 'hours', value: 0 } as const])(
    'says any time before the start with no policy (%j)',
    (cancellationPolicy) => {
      expect(note({ cancellationPolicy })).toBe(
        'You can reschedule or cancel online any time before it starts, using the button above.',
      );
    },
  );

  it('says it is too late from the cutoff on', () => {
    expect(note({ now: new Date('2026-12-22T04:00:00.000Z') })).toBe(
      "It's too late to reschedule or cancel this booking online. To make a change, contact Acme Salon directly.",
    );
  });

  it('names only the action the business offers', () => {
    expect(
      note({ setup: { allowRescheduling: false, allowCancellations: true } }),
    ).toContain('You can cancel online until');
    expect(
      note({ setup: { allowRescheduling: true, allowCancellations: false } }),
    ).toContain('You can reschedule online until');
  });

  it('is empty when the business offers neither', () => {
    expect(
      note({ setup: { allowRescheduling: false, allowCancellations: false } }),
    ).toBe('');
  });
});
