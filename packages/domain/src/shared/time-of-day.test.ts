import { describe, expect, it } from 'vitest';
import { isTimeOfDay, timeOfDayRangeProblem, weekHoursProblem } from './time-of-day';

describe('isTimeOfDay', () => {
  it.each(['00:00', '09:30', '23:59'])('accepts %s', (value) => {
    expect(isTimeOfDay(value)).toBe(true);
  });

  it.each(['24:00', '25:00', '99:99', '09:60', '9:00', '09:00:00', '', 'noon', 900])(
    'refuses %j',
    (value) => {
      expect(isTimeOfDay(value)).toBe(false);
    },
  );
});

describe('timeOfDayRangeProblem', () => {
  it('accepts an end after the start', () => {
    expect(timeOfDayRangeProblem('09:00', '09:30')).toBeNull();
  });

  it.each([
    ['14:00', '13:00'],
    ['10:00', '10:00'],
    ['22:00', '02:00'],
  ])('refuses %s–%s', (start, end) => {
    expect(timeOfDayRangeProblem(start, end)).toBe('The end time must be after the start time');
  });

  it('refuses times that do not exist', () => {
    expect(timeOfDayRangeProblem('25:00', '99:99')).toMatch(/HH:mm/);
  });
});

describe('weekHoursProblem', () => {
  it('accepts a normal week', () => {
    expect(
      weekHoursProblem({
        monday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
        sunday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
      }),
    ).toBeNull();
  });

  it('refuses a day that closes before it opens', () => {
    expect(
      weekHoursProblem({ tuesday: { enabled: true, openTime: '17:00', closeTime: '09:00' } }),
    ).toBe('Tuesday: the closing time must be after the opening time');
  });

  it('lets a day that is off keep a backwards range', () => {
    expect(
      weekHoursProblem({ tuesday: { enabled: false, openTime: '17:00', closeTime: '09:00' } }),
    ).toBeNull();
  });

  it('refuses times that do not exist, even on a day that is off', () => {
    expect(
      weekHoursProblem({ friday: { enabled: false, openTime: '25:00', closeTime: '99:99' } }),
    ).toMatch(/^Friday: times must be/);
  });
});
