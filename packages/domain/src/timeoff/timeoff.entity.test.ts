import { describe, it, expect } from 'vitest';
import { MAX_TIMEOFF_DAYS, Timeoff } from './timeoff.entity';
import type { UserRole } from '../user/types';

// Signature: (role, targetRole, isSelf, isPartOfSameBusiness)
// Self: any role except No Access, inside your own business. Others: only roles below yours, same business
// (Platform Owner: any business, never another Platform Owner).

type Check = (
  role: UserRole,
  targetRole: UserRole,
  isSelf: boolean,
  isPartOfSameBusiness: boolean,
) => boolean;

const CHECKS: [string, Check][] = [
  ['canCreateTimeoff', (...args) => Timeoff.canCreateTimeoff(...args)],
  ['canUpdateTimeoff', (...args) => Timeoff.canUpdateTimeoff(...args)],
  ['canDeleteTimeoff', (...args) => Timeoff.canDeleteTimeoff(...args)],
];

describe.each(CHECKS)('Timeoff.%s', (_, check) => {
  it.each<[UserRole, UserRole, boolean, boolean, boolean]>([
    // role, target, isSelf, sameBusiness, expected
    ['Business Owner', 'Platform Owner', false, true, false],
    ['Admin', 'Platform Owner', false, true, false],
    ['Admin', 'Business Owner', false, true, false],
    ['Admin', 'Admin', false, true, false],
    ['Business Owner', 'Standard', false, false, false],
    ['Enhanced', 'Standard', false, true, false],
    ['Platform Owner', 'Business Owner', false, false, true],
    ['Business Owner', 'Admin', false, true, true],
    ['Admin', 'Standard', false, true, true],
    ['Standard', 'Standard', true, true, true],
    ['Standard', 'Standard', true, false, false],
    ['No Access', 'No Access', true, true, false],
  ])('%s → %s (self: %s, same business: %s) → %s', (role, target, isSelf, same, expected) => {
    expect(check(role, target, isSelf, same)).toBe(expected);
  });
});

describe('Timeoff.timeRangeProblem', () => {
  it('accepts a time off that ends after it starts', () => {
    expect(
      Timeoff.timeRangeProblem('2025-06-16T10:00:00.000Z', '2025-06-16T12:00:00.000Z', false),
    ).toBeNull();
  });

  it('accepts a single all-day time off, which starts and ends at the same time', () => {
    expect(
      Timeoff.timeRangeProblem('2025-06-16T00:00:00.000Z', '2025-06-16T00:00:00.000Z', true),
    ).toBeNull();
  });

  it.each([
    ['ends before it starts', '2025-06-16T12:00:00.000Z', '2025-06-16T10:00:00.000Z', false],
    ['ends the moment it starts', '2025-06-16T10:00:00.000Z', '2025-06-16T10:00:00.000Z', false],
    [
      'is all day and ends the day before',
      '2025-06-16T00:00:00.000Z',
      '2025-06-15T00:00:00.000Z',
      true,
    ],
  ])('refuses a time off that %s', (_, start, end, allDay) => {
    expect(Timeoff.timeRangeProblem(start, end, allDay)).toBe(
      'The time off must end after it starts',
    );
  });

  it('refuses a time off longer than a year', () => {
    expect(
      Timeoff.timeRangeProblem('2025-01-01T00:00:00.000Z', '2026-01-03T00:00:00.000Z', true),
    ).toBe(`A time off can last at most ${MAX_TIMEOFF_DAYS} days`);
  });

  it('refuses dates that are not dates', () => {
    expect(Timeoff.timeRangeProblem('soon', '2025-06-16T10:00:00.000Z', false)).toBe(
      'The time off needs a valid start and end',
    );
  });
});
