import { isSupportedRecurrence } from './recurrence';

describe('isSupportedRecurrence', () => {
  it.each([
    'FREQ=DAILY',
    'FREQ=WEEKLY;BYDAY=MO,WE,FR',
    'FREQ=MONTHLY;BYDAY=-1FR',
    'FREQ=YEARLY;INTERVAL=2;COUNT=5',
    'FREQ=WEEKLY;UNTIL=20261231',
    'FREQ=WEEKLY;UNTIL=20261231T235959Z',
  ])('accepts %s', (rule) => {
    expect(isSupportedRecurrence(rule)).toBe(true);
  });

  it.each([
    '',
    'weekly',
    'FREQ=HOURLY',
    'INTERVAL=2',
    'FREQ=DAILY;INTERVAL=0',
    'FREQ=DAILY;COUNT=0',
    'FREQ=DAILY;FREQ=WEEKLY',
    'FREQ=WEEKLY;BYDAY=1MO',
    'FREQ=WEEKLY;BYDAY=XX',
    'FREQ=MONTHLY;BYMONTHDAY=15',
    'FREQ=DAILY;UNTIL=20260231',
    'FREQ=DAILY;COUNT=2;UNTIL=20261231',
    42,
  ])('refuses %s', (rule) => {
    expect(isSupportedRecurrence(rule)).toBe(false);
  });
});
