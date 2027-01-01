import { describe, expect, test } from 'bun:test';
import { bookingPoliciesProblem } from './booking.vo';

const policies = {
  leadTime: { unit: 'hours' as const, value: 2 },
  scheduleWindow: { unit: 'days' as const, value: 30 },
  cancellationPolicy: { unit: 'hours' as const, value: 24 },
};

describe('bookingPoliciesProblem', () => {
  test('accepts sensible policies', () => {
    expect(bookingPoliciesProblem(policies)).toBeNull();
    expect(bookingPoliciesProblem({ ...policies, cancellationPolicy: null })).toBeNull();
    expect(
      bookingPoliciesProblem({ ...policies, scheduleWindow: { unit: 'months', value: 24 } }),
    ).toBeNull();
  });

  test('refuses a lead time as long as the window or longer', () => {
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'days', value: 30 } })).toBe(
      'lead_not_shorter',
    );
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'weeks', value: 5 } })).toBe(
      'lead_not_shorter',
    );
  });

  test('refuses a window over two years', () => {
    expect(
      bookingPoliciesProblem({ ...policies, scheduleWindow: { unit: 'months', value: 999999999 } }),
    ).toBe('window_too_long');
  });

  test('refuses a cancellation notice over two years', () => {
    expect(
      bookingPoliciesProblem({ ...policies, cancellationPolicy: { unit: 'weeks', value: 105 } }),
    ).toBe('cancellation_too_long');
  });

  test('refuses values that are not whole numbers of 0 or more', () => {
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'hours', value: -1 } })).toBe(
      'not_whole_number',
    );
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'hours', value: NaN } })).toBe(
      'not_whole_number',
    );
  });
});
