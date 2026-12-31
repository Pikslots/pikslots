import { describe, expect, it } from 'vitest';
import {
  bookingWindowRange,
  diffInCalendarDays,
  findFreeSlots,
  findUnavailableReasons,
  formatIsoInTimezone,
  getCurrentTimeInUTC,
  getWeekDay,
  isoToMillis,
  millisToIso,
  toBlockedTimes,
  utcIsoToTimezone,
  workingHourToUTC,
  workingWindow,
} from './index';

describe('getCurrentTimeInUTC', () => {
  it('returns a UTC ISO 8601 string ending in Z', () => {
    const result = getCurrentTimeInUTC();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('is close to the actual current time', () => {
    const before = Date.now();
    const result = getCurrentTimeInUTC();
    const after = Date.now();
    const resultMs = new Date(result).getTime();
    expect(resultMs).toBeGreaterThanOrEqual(before);
    expect(resultMs).toBeLessThanOrEqual(after);
  });
});

describe('getWeekDay', () => {
  it('returns the lowercase weekday name for a given date', () => {
    expect(getWeekDay('2025-06-16')).toBe('monday');
    expect(getWeekDay('2025-06-17')).toBe('tuesday');
    expect(getWeekDay('2025-06-22')).toBe('sunday');
  });

  it('treats the date as UTC regardless of local timezone', () => {
    expect(getWeekDay('2025-01-01')).toBe('wednesday');
  });
});

describe('workingHourToUTC', () => {
  it('converts a local time on a given date to UTC', () => {
    // America/New_York is UTC-4 in June (EDT)
    expect(workingHourToUTC('2025-06-16', '09:00', 'America/New_York')).toBe(
      '2025-06-16T13:00:00.000Z',
    );
  });

  it('handles a timezone with a positive UTC offset', () => {
    // Asia/Karachi is UTC+5
    expect(workingHourToUTC('2025-06-16', '09:00', 'Asia/Karachi')).toBe(
      '2025-06-16T04:00:00.000Z',
    );
  });

  it('correctly handles DST transitions', () => {
    // America/New_York is UTC-5 in January (EST, no DST)
    expect(workingHourToUTC('2025-01-16', '09:00', 'America/New_York')).toBe(
      '2025-01-16T14:00:00.000Z',
    );
    // America/New_York is UTC-4 in June (EDT)
    expect(workingHourToUTC('2025-06-16', '09:00', 'America/New_York')).toBe(
      '2025-06-16T13:00:00.000Z',
    );
  });
});

describe('isoToMillis', () => {
  it('parses a UTC ISO string into milliseconds since epoch', () => {
    expect(isoToMillis('2025-06-16T14:00:00.000Z')).toBe(1750082400000);
  });

  it('round-trips with millisToIso', () => {
    const iso = '2025-06-16T14:00:00.000Z';
    expect(millisToIso(isoToMillis(iso))).toBe(iso);
  });
});

describe('millisToIso', () => {
  it('converts a Unix timestamp in milliseconds to a UTC ISO string', () => {
    expect(millisToIso(1750082400000)).toBe('2025-06-16T14:00:00.000Z');
  });

  it('round-trips with isoToMillis', () => {
    const ms = 1750082400000;
    expect(isoToMillis(millisToIso(ms))).toBe(ms);
  });
});

describe('utcIsoToTimezone', () => {
  it('converts a UTC ISO string to the equivalent local time with offset', () => {
    expect(utcIsoToTimezone('2025-06-16T14:00:00.000Z', 'America/New_York')).toBe(
      '2025-06-16T10:00:00.000-04:00',
    );
  });

  it('handles a positive UTC offset timezone', () => {
    expect(utcIsoToTimezone('2025-06-16T04:00:00.000Z', 'Asia/Karachi')).toBe(
      '2025-06-16T09:00:00.000+05:00',
    );
  });

  it('rolls over to the previous/next calendar day when the offset crosses midnight', () => {
    expect(utcIsoToTimezone('2025-06-16T02:00:00.000Z', 'America/New_York')).toBe(
      '2025-06-15T22:00:00.000-04:00',
    );
  });
});

describe('formatIsoInTimezone', () => {
  it('formats using the default format when none is provided', () => {
    expect(formatIsoInTimezone('2025-06-16T14:00:00.000Z', 'America/New_York')).toBe('16 Jun 2025');
  });

  it('formats using a custom format string', () => {
    expect(formatIsoInTimezone('2025-06-16T14:00:00.000Z', 'America/New_York', 'HH:mm')).toBe(
      '10:00',
    );
  });

  it('shifts the date across the day boundary for the target timezone', () => {
    expect(formatIsoInTimezone('2025-06-16T02:00:00.000Z', 'America/New_York', 'd MMM yyyy')).toBe(
      '15 Jun 2025',
    );
  });

  it('writes the date in the given locale', () => {
    expect(formatIsoInTimezone('2025-06-16T14:00:00.000Z', 'America/New_York', 'DDD')).toBe(
      'June 16, 2025',
    );
    expect(formatIsoInTimezone('2025-06-16T14:00:00.000Z', 'Europe/Moscow', 'DDD', 'ru')).toBe(
      '16 июня 2025 г.',
    );
  });
});

describe('diffInCalendarDays', () => {
  it('returns 1 when start and end fall on the same calendar day', () => {
    expect(diffInCalendarDays('2025-06-16T14:00:00.000Z', '2025-06-16T20:00:00.000Z', 'UTC')).toBe(
      1,
    );
  });

  it('returns 2 for two consecutive UTC calendar days when the timezone does not pull them back together', () => {
    expect(diffInCalendarDays('2025-06-16T22:00:00.000Z', '2025-06-17T02:00:00.000Z', 'UTC')).toBe(
      2,
    );
  });

  it('collapses to 1 when the timezone offset pulls both instants onto the same local day', () => {
    // Both instants land on 16 June in America/New_York (UTC-4), despite
    // being on different UTC calendar days.
    expect(
      diffInCalendarDays(
        '2025-06-16T22:00:00.000Z',
        '2025-06-17T02:00:00.000Z',
        'America/New_York',
      ),
    ).toBe(1);
  });

  it('ignores time-of-day and counts only calendar dates in the given timezone', () => {
    // In UTC these are the same day; in America/New_York the first one lands on the previous day.
    expect(
      diffInCalendarDays(
        '2025-06-16T02:00:00.000Z',
        '2025-06-16T23:00:00.000Z',
        'America/New_York',
      ),
    ).toBe(2);
  });

  it('counts across multiple days inclusively', () => {
    expect(diffInCalendarDays('2025-06-16T00:00:00.000Z', '2025-06-20T00:00:00.000Z', 'UTC')).toBe(
      5,
    );
  });
});

describe('bookingWindowRange', () => {
  it('starts after the lead time and ends at the end of the scheduling window', () => {
    const range = bookingWindowRange(
      'UTC',
      { unit: 'hours', value: 2 },
      { unit: 'days', value: 10 },
      '2026-12-19T09:30:00.000Z',
    );
    expect(range).toEqual({
      start: '2026-12-19T11:30:00.000Z',
      end: '2026-12-29T00:00:00.000Z',
    });
  });

  it('anchors the window end to midnight in the business timezone', () => {
    const range = bookingWindowRange(
      'Asia/Karachi',
      { unit: 'minutes', value: 0 },
      { unit: 'days', value: 1 },
      '2026-12-19T20:00:00.000Z', // 01:00 on Dec 20 in Karachi
    );
    expect(range.end).toBe('2026-12-20T19:00:00.000Z'); // midnight Dec 21 Karachi
  });
});

describe('toBlockedTimes', () => {
  it('converts ranges to milliseconds', () => {
    expect(
      toBlockedTimes([
        { startTime: '1970-01-01T00:00:01.000Z', endTime: '1970-01-01T00:00:02.000Z' },
      ]),
    ).toEqual([{ startMs: 1000, endMs: 2000 }]);
  });
});

describe('workingWindow', () => {
  it('returns the hours in UTC and one buffer past closing', () => {
    const hours = { openTime: '09:00', closeTime: '17:00' };
    expect(workingWindow('2026-12-23', hours, 'Asia/Karachi', 15)).toEqual({
      start: '2026-12-23T04:00:00.000Z',
      end: '2026-12-23T12:00:00.000Z',
      lookupEnd: '2026-12-23T12:15:00.000Z',
    });
  });
});

describe('findFreeSlots', () => {
  const at = (time: string) => `2026-12-23T${time}:00.000Z`; // a Wednesday
  const starts = (overrides: Partial<Parameters<typeof findFreeSlots>[0]> = {}) =>
    findFreeSlots({
      date: '2026-12-23',
      timezone: 'UTC',
      dayHours: { enabled: true, openTime: '09:00', closeTime: '12:00' },
      durationInMins: 60,
      bufferTimeInMins: 0,
      earliestStartMs: 0,
      blocked: [],
      breaks: [],
      ...overrides,
    }).map((slot) => slot.startTime);
  const blocked = (start: string, end: string) =>
    toBlockedTimes([{ startTime: at(start), endTime: at(end) }]);

  it('fills the working hours when nothing is blocked', () => {
    expect(starts()).toEqual([at('09:00'), at('10:00'), at('11:00')]);
  });

  it('returns nothing on a day off', () => {
    const dayHours = { enabled: false, openTime: '09:00', closeTime: '12:00' };
    expect(starts({ dayHours })).toEqual([]);
  });

  it('skips blocked times but allows a slot to touch them', () => {
    expect(starts({ blocked: blocked('10:00', '11:00') })).toEqual([at('09:00'), at('11:00')]);
  });

  it('keeps the buffer before something that starts at closing time', () => {
    const lastSlot = { durationInMins: 180, blocked: blocked('12:00', '13:00') };
    expect(starts({ ...lastSlot, bufferTimeInMins: 0 })).toEqual([at('09:00')]);
    expect(starts({ ...lastSlot, bufferTimeInMins: 15 })).toEqual([]);
  });

  it('applies a break only on its own weekday', () => {
    const lunch = { startTime: '10:00', endTime: '11:00' };
    expect(starts({ breaks: [{ day: 'wednesday', ...lunch }] })).toHaveLength(2);
    expect(starts({ breaks: [{ day: 'monday', ...lunch }] })).toHaveLength(3);
  });

  it('keeps the grid where it is and drops the slots before the earliest start', () => {
    expect(starts({ earliestStartMs: isoToMillis(at('09:31')) })).toEqual([
      at('10:00'),
      at('11:00'),
    ]);
    expect(starts({ earliestStartMs: isoToMillis(at('10:00')) })).toEqual([
      at('10:00'),
      at('11:00'),
    ]);
  });

  it('steps by duration plus buffer from opening time', () => {
    expect(starts({ durationInMins: 45, bufferTimeInMins: 10 })).toEqual([
      at('09:00'),
      at('09:55'),
      at('10:50'),
    ]);
  });

  it('returns nothing for a duration of zero', () => {
    expect(starts({ durationInMins: 0 })).toEqual([]);
  });
});

describe('findUnavailableReasons', () => {
  const at = (time: string) => `2026-12-23T${time}:00.000Z`; // a Wednesday
  const open = { enabled: true, openTime: '09:00', closeTime: '17:00' };
  const closed = { ...open, enabled: false };
  const reasons = (
    start: string,
    end: string,
    overrides: Partial<Parameters<typeof findUnavailableReasons>[0]> = {},
  ) =>
    findUnavailableReasons({
      startTime: at(start),
      endTime: at(end),
      timezone: 'UTC',
      workingHours: { wednesday: open, thursday: open, tuesday: closed },
      breaks: [],
      timeOff: [],
      ...overrides,
    });
  const lunch = [{ day: 'wednesday', startTime: '12:00', endTime: '13:00' }];
  const timeOff = toBlockedTimes([{ startTime: at('14:00'), endTime: at('15:00') }]);

  it('finds nothing wrong with a time inside the working hours', () => {
    expect(reasons('09:00', '10:00')).toEqual([]);
    expect(reasons('16:00', '17:00')).toEqual([]);
  });

  it('reports a time before opening, past closing, or on a day off', () => {
    expect(reasons('08:30', '09:30')).toEqual(['outside_working_hours']);
    expect(reasons('16:30', '17:30')).toEqual(['outside_working_hours']);
    expect(
      findUnavailableReasons({
        startTime: '2026-12-22T10:00:00.000Z', // the Tuesday
        endTime: '2026-12-22T11:00:00.000Z',
        timezone: 'UTC',
        workingHours: { tuesday: closed },
        breaks: [],
        timeOff: [],
      }),
    ).toEqual(['outside_working_hours']);
  });

  it('reads the working hours of the day the time starts on where the business is', () => {
    // 23:00 UTC on Wednesday is 09:00 on Thursday in Sydney
    const sydney = { timezone: 'Australia/Sydney' };
    expect(reasons('23:00', '23:30', sydney)).toEqual([]);
    expect(reasons('10:00', '11:00', sydney)).toEqual(['outside_working_hours']); // 20:00 there
  });

  it('reports a time that overlaps a break, but not one that touches it', () => {
    expect(reasons('12:30', '13:30', { breaks: lunch })).toEqual(['break']);
    expect(reasons('11:00', '12:00', { breaks: lunch })).toEqual([]);
    expect(reasons('13:00', '14:00', { breaks: lunch })).toEqual([]);
  });

  it("ignores another weekday's break", () => {
    const breaks = [{ ...lunch[0], day: 'monday' }];
    expect(reasons('12:00', '13:00', { breaks })).toEqual([]);
  });

  it('reports a time that overlaps time off, but not one that touches it', () => {
    expect(reasons('14:30', '15:30', { timeOff })).toEqual(['time_off']);
    expect(reasons('15:00', '16:00', { timeOff })).toEqual([]);
  });

  it('reports every reason that applies', () => {
    const allDayOff = toBlockedTimes([{ startTime: at('00:00'), endTime: at('23:59') }]);
    expect(reasons('12:30', '17:30', { breaks: lunch, timeOff: allDayOff })).toEqual([
      'outside_working_hours',
      'break',
      'time_off',
    ]);
  });
});
