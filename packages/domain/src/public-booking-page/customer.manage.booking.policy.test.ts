import { describe, expect, it } from 'vitest';
import {
  lastChangeTime,
  customerManageBookingActionState,
  offersCustomerManageBookingLink,
} from './customer.manage.booking.policy';

const START = '2026-12-28T10:00:00.000Z';
const BOTH_ON = { allowRescheduling: true, allowCancellations: true };
const ONE_HOUR = { cancellationPolicy: { unit: 'hours' as const, value: 1 } };
const NO_POLICY = { cancellationPolicy: null };
const BOOKING = { bookingStartTime: START, status: 'confirmed' as const };

describe('lastChangeTime', () => {
  it('is the start when there is no policy', () => {
    expect(lastChangeTime(START, null).toISOString()).toBe(START);
  });

  it('subtracts minutes, hours, days and weeks', () => {
    expect(lastChangeTime(START, { unit: 'minutes', value: 30 }).toISOString()).toBe(
      '2026-12-28T09:30:00.000Z',
    );
    expect(lastChangeTime(START, { unit: 'hours', value: 1 }).toISOString()).toBe(
      '2026-12-28T09:00:00.000Z',
    );
    expect(lastChangeTime(START, { unit: 'days', value: 2 }).toISOString()).toBe(
      '2026-12-26T10:00:00.000Z',
    );
    expect(lastChangeTime(START, { unit: 'weeks', value: 1 }).toISOString()).toBe(
      '2026-12-21T10:00:00.000Z',
    );
  });

  it('subtracts calendar months', () => {
    expect(lastChangeTime(START, { unit: 'months', value: 1 }).toISOString()).toBe(
      '2026-11-28T10:00:00.000Z',
    );
  });

  it('treats a zero policy as none', () => {
    expect(lastChangeTime(START, { unit: 'hours', value: 0 }).toISOString()).toBe(START);
  });
});

describe('customerManageBookingActionState', () => {
  const before = (iso: string) => new Date(iso);

  it('allows both actions well before the cut-off', () => {
    const now = before('2026-12-27T10:00:00.000Z');
    expect(customerManageBookingActionState('reschedule', BOOKING, BOTH_ON, ONE_HOUR, now)).toEqual(
      {
        allowed: true,
        blockedReason: null,
      },
    );
    expect(customerManageBookingActionState('cancel', BOOKING, BOTH_ON, ONE_HOUR, now)).toEqual({
      allowed: true,
      blockedReason: null,
    });
  });

  it('blocks an action the business switched off', () => {
    const now = before('2026-12-27T10:00:00.000Z');
    const setup = { allowRescheduling: false, allowCancellations: true };
    expect(
      customerManageBookingActionState('reschedule', BOOKING, setup, ONE_HOUR, now).blockedReason,
    ).toBe('disabled');
    expect(customerManageBookingActionState('cancel', BOOKING, setup, ONE_HOUR, now).allowed).toBe(
      true,
    );
  });

  it('blocks inside the cancellation policy', () => {
    const now = before('2026-12-28T09:30:00.000Z');
    expect(
      customerManageBookingActionState('cancel', BOOKING, BOTH_ON, ONE_HOUR, now).blockedReason,
    ).toBe('too_late');
  });

  it('blocks exactly at the cut-off', () => {
    const now = before('2026-12-28T09:00:00.000Z');
    expect(
      customerManageBookingActionState('cancel', BOOKING, BOTH_ON, ONE_HOUR, now).blockedReason,
    ).toBe('too_late');
  });

  it('allows changes until the start when there is no policy', () => {
    const now = before('2026-12-28T09:59:00.000Z');
    expect(
      customerManageBookingActionState('reschedule', BOOKING, BOTH_ON, NO_POLICY, now).allowed,
    ).toBe(true);
  });

  it('blocks once the booking has started', () => {
    const now = before('2026-12-28T10:00:00.000Z');
    expect(
      customerManageBookingActionState('reschedule', BOOKING, BOTH_ON, NO_POLICY, now)
        .blockedReason,
    ).toBe('started');
  });
});

describe('customerManageBookingActionState for a cancelled booking', () => {
  it.each(['reschedule', 'cancel'] as const)('refuses %s', (action) => {
    expect(
      customerManageBookingActionState(
        action,
        { bookingStartTime: START, status: 'cancelled' },
        BOTH_ON,
        NO_POLICY,
        new Date('2026-12-27T10:00:00.000Z'),
      ),
    ).toEqual({ allowed: false, blockedReason: 'cancelled' });
  });
});

describe('offersCustomerManageBookingLink', () => {
  it('is true when either action is on', () => {
    expect(
      offersCustomerManageBookingLink({ allowRescheduling: true, allowCancellations: false }),
    ).toBe(true);
    expect(
      offersCustomerManageBookingLink({ allowRescheduling: false, allowCancellations: true }),
    ).toBe(true);
    expect(
      offersCustomerManageBookingLink({ allowRescheduling: false, allowCancellations: false }),
    ).toBe(false);
  });
});
