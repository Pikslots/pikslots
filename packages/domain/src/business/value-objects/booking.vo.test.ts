import { describe, expect, it } from 'vitest';
import { bookingPoliciesProblem } from './booking.vo';

const policies = {
  leadTime: { unit: 'hours' as const, value: 2 },
  scheduleWindow: { unit: 'days' as const, value: 30 },
  cancellationPolicy: { unit: 'hours' as const, value: 24 },
};

describe('bookingPoliciesProblem', () => {
  it('accepts sensible policies', () => {
    expect(bookingPoliciesProblem(policies)).toBeNull();
    expect(bookingPoliciesProblem({ ...policies, cancellationPolicy: null })).toBeNull();
  });

  it('accepts a window of exactly two years, counting a month as 30 days', () => {
    expect(
      bookingPoliciesProblem({ ...policies, scheduleWindow: { unit: 'days', value: 730 } }),
    ).toBeNull();
    expect(
      bookingPoliciesProblem({ ...policies, scheduleWindow: { unit: 'months', value: 24 } }),
    ).toBeNull();
  });

  it('refuses a lead time longer than the window', () => {
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'weeks', value: 5 } })).toBe(
      'The lead time must be shorter than the scheduling window',
    );
  });

  it('refuses a lead time equal to the window, which leaves nothing to book', () => {
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'days', value: 30 } })).toBe(
      'The lead time must be shorter than the scheduling window',
    );
  });

  it('refuses a window of 0', () => {
    expect(
      bookingPoliciesProblem({
        ...policies,
        leadTime: { unit: 'minutes', value: 0 },
        scheduleWindow: { unit: 'days', value: 0 },
      }),
    ).toBe('The lead time must be shorter than the scheduling window');
  });

  it('refuses a window of 999999999 months', () => {
    expect(
      bookingPoliciesProblem({ ...policies, scheduleWindow: { unit: 'months', value: 999999999 } }),
    ).toBe('The scheduling window can be at most 2 years');
  });

  it('refuses a cancellation notice over two years', () => {
    expect(
      bookingPoliciesProblem({ ...policies, cancellationPolicy: { unit: 'weeks', value: 105 } }),
    ).toBe('The cancellation notice can be at most 2 years');
  });

  it('refuses values that are not whole numbers of 0 or more', () => {
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'hours', value: -1 } })).toBe(
      'Booking policy times must be whole numbers of 0 or more',
    );
    expect(bookingPoliciesProblem({ ...policies, leadTime: { unit: 'hours', value: 1.5 } })).toBe(
      'Booking policy times must be whole numbers of 0 or more',
    );
  });
});
