import { DateTime } from 'luxon';

/**
 * Returns the current time as a UTC ISO 8601 string.
 *
 * @returns e.g. "2025-06-16T14:30:00.000Z"
 */
export function getCurrentTimeInUTC(): string {
  return DateTime.utc().toISO()!;
}

/**
 * Returns the lowercase weekday name for a given date string.
 *
 * @param date - 'YYYY-MM-DD'
 * @returns e.g. "monday" | "tuesday" | ... | "sunday"
 */
export function getWeekDay(date: string): string {
  return DateTime.fromISO(date, { zone: 'utc' }).weekdayLong!.toLowerCase();
}

/**
 * Converts a working hour boundary (HH:mm local time) on a given date to a UTC ISO 8601 string.
 * Correctly handles DST transitions.
 *
 * @param date     - 'YYYY-MM-DD'
 * @param time     - 'HH:mm' (24-hour)
 * @param timezone - IANA timezone, e.g. 'America/New_York'
 * @returns ISO 8601 UTC string, e.g. "2025-06-16T13:00:00.000Z"
 */
export function workingHourToUTC(date: string, time: string, timezone: string): string {
  return DateTime.fromISO(`${date}T${time}`, { zone: timezone }).toUTC().toISO()!;
}

/**
 * Parses a UTC ISO 8601 string and returns the equivalent Unix timestamp in milliseconds.
 * Pinned to UTC so the result is never affected by the server's local timezone.
 *
 * @param isoString - ISO 8601 UTC string, e.g. "2025-06-16T14:00:00.000Z"
 * @returns Milliseconds since Unix epoch, e.g. 1750082400000
 */
export function isoToMillis(isoString: string): number {
  return DateTime.fromISO(isoString, { zone: 'utc' }).toMillis();
}

/**
 * Converts a UTC ISO 8601 string to the equivalent local time in the given
 * timezone, returned as an ISO 8601 string (with the timezone offset, not Z).
 *
 * @param isoString - UTC ISO 8601 string, e.g. "2025-06-16T14:00:00.000Z"
 * @param timezone  - IANA timezone, e.g. "America/New_York"
 * @returns ISO 8601 string in the target timezone, e.g. "2025-06-16T10:00:00.000-04:00"
 */
export function utcIsoToTimezone(isoString: string, timezone: string): string {
  return DateTime.fromISO(isoString, { zone: 'utc' }).setZone(timezone).toISO()!;
}

/**
 * Converts a Unix timestamp in milliseconds to a UTC ISO 8601 string.
 * The inverse of `isoToMillis`.
 *
 * @param ms - Milliseconds since Unix epoch, e.g. 1750082400000
 * @returns ISO 8601 UTC string, e.g. "2025-06-16T14:00:00.000Z"
 */
export function millisToIso(ms: number): string {
  return DateTime.fromMillis(ms, { zone: 'utc' }).toISO()!;
}

/**
 * Formats a UTC ISO 8601 string as a human-readable date/time in the given timezone.
 * Generic display formatter usable for any UTC timestamp (time off, bookings, breaks, etc).
 *
 * @param isoString - UTC ISO 8601 string, e.g. "2025-06-16T14:00:00.000Z"
 * @param timezone  - IANA timezone, e.g. "America/New_York"
 * @param format    - Luxon format tokens, defaults to "d MMM yyyy", e.g. "16 Jun 2025"
 * @param locale    - BCP 47 tag for month names and localized tokens such as "DDD", e.g. "ru". English when omitted
 * @returns the formatted date/time string in the target timezone
 */
export function formatIsoInTimezone(
  isoString: string,
  timezone: string,
  format: string = 'd MMM yyyy',
  locale: string = 'en-US',
): string {
  return DateTime.fromISO(isoString, { zone: 'utc' })
    .setZone(timezone)
    .setLocale(locale)
    .toFormat(format);
}

/**
 * Counts the inclusive number of calendar days between two UTC ISO 8601 strings
 * in the given timezone, ignoring the time-of-day component entirely.
 * e.g. same calendar date for start and end => 1.
 *
 * @param startIsoString - UTC ISO 8601 string, e.g. "2025-06-16T22:00:00.000Z"
 * @param endIsoString   - UTC ISO 8601 string, e.g. "2025-06-17T02:00:00.000Z"
 * @param timezone       - IANA timezone, e.g. "America/New_York"
 * @returns inclusive count of calendar days, e.g. 2
 */
export function diffInCalendarDays(
  startIsoString: string,
  endIsoString: string,
  timezone: string,
): number {
  const start = DateTime.fromISO(startIsoString, { zone: 'utc' }).setZone(timezone).startOf('day');
  const end = DateTime.fromISO(endIsoString, { zone: 'utc' }).setZone(timezone).startOf('day');
  return Math.round(end.diff(start, 'days').days) + 1;
}

export type SchedulingWindowUnit = 'minutes' | 'hours' | 'days' | 'weeks' | 'months';

export interface SchedulingWindowInput {
  unit: SchedulingWindowUnit;
  value: number;
}

/**
 * Returns the calendar dates ('YYYY-MM-DD') in `timezone` that fall within a
 * scheduling window, starting from today (in `timezone`) up to but excluding
 * `start + value units`. e.g. unit: 'days', value: 10 → today .. today+9.
 *
 * @param timezone - IANA timezone, e.g. 'America/New_York'
 * @param window   - how far out the business accepts bookings
 * @param fromIso  - optional UTC ISO 8601 instant to anchor the window (defaults to now)
 * @returns 'YYYY-MM-DD' dates inside the window
 */
export function createDatesWithinShedulingWindow(
  timezone: string,
  window: SchedulingWindowInput,
  fromIso?: string,
): string[] {
  const base = fromIso ? DateTime.fromISO(fromIso, { zone: 'utc' }) : DateTime.utc();
  const start = base.setZone(timezone).startOf('day');
  const end = start.plus({ [window.unit]: window.value });

  const dates: string[] = [];
  let cursor = start;
  while (cursor < end) {
    dates.push(cursor.toFormat('yyyy-MM-dd'));
    cursor = cursor.plus({ days: 1 });
  }
  return dates;
}

/**
 * The span in which a customer may book on the public booking page.
 *
 * - `start` is now plus the lead time (bookings need at least that much notice).
 * - `end` follows `createDatesWithinShedulingWindow`: start of today in
 *   `timezone` plus the scheduling window, so both use the same last day.
 *
 * @param timezone  - IANA timezone, e.g. 'America/New_York'
 * @param leadTime  - minimum notice, e.g. { unit: 'hours', value: 2 }
 * @param window    - how far out the business accepts bookings
 * @param fromIso   - optional UTC ISO 8601 instant used as "now"
 * @returns UTC ISO 8601 strings; `start` may be after `end` when nothing is bookable
 */
export function bookingWindowRange(
  timezone: string,
  leadTime: SchedulingWindowInput,
  window: SchedulingWindowInput,
  fromIso?: string,
): { start: string; end: string } {
  const now = fromIso ? DateTime.fromISO(fromIso, { zone: 'utc' }) : DateTime.utc();
  const start = now.plus({ [leadTime.unit]: leadTime.value });
  const end = now
    .setZone(timezone)
    .startOf('day')
    .plus({ [window.unit]: window.value });
  return { start: start.toUTC().toISO()!, end: end.toUTC().toISO()! };
}

export interface TimeRange {
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
}

export interface BlockedTime {
  startMs: number;
  endMs: number;
}

export interface FreeSlotsInput {
  date: string; // 'YYYY-MM-DD' in `timezone`
  timezone: string; // IANA timezone, e.g. 'America/New_York'
  dayHours: { enabled: boolean; openTime: string; closeTime: string }; // local 'HH:mm'
  durationInMins: number;
  bufferTimeInMins: number;
  earliestStartMs: number; // no slot starts before this
  blocked: BlockedTime[]; // bookings, classes and time off; may cover other days too
  breaks: { day: string; startTime: string; endTime: string }[]; // of any weekday, in local 'HH:mm'
}

/**
 * Converts UTC ISO 8601 time ranges to milliseconds, so they are quick to compare.
 *
 * @param ranges - e.g. [{ startTime: "2025-06-16T09:00:00.000Z", endTime: "2025-06-16T10:00:00.000Z" }]
 * @returns the same ranges as Unix timestamps in milliseconds
 */
export function toBlockedTimes(ranges: TimeRange[]): BlockedTime[] {
  return ranges.map((range) => ({
    startMs: isoToMillis(range.startTime),
    endMs: isoToMillis(range.endTime),
  }));
}

/**
 * Returns the working hours of a date as UTC ISO 8601 strings.
 *
 * @param date             - 'YYYY-MM-DD'
 * @param dayHours         - local opening and closing time, 'HH:mm' (24-hour)
 * @param timezone         - IANA timezone, e.g. 'America/New_York'
 * @param bufferTimeInMins - gap to keep after an appointment
 * @returns `lookupEnd` is one buffer past closing: whatever starts before it
 *   still blocks the last slot of the day
 */
export function workingWindow(
  date: string,
  dayHours: { openTime: string; closeTime: string },
  timezone: string,
  bufferTimeInMins: number,
): { start: string; end: string; lookupEnd: string } {
  const end = workingHourToUTC(date, dayHours.closeTime, timezone);
  return {
    start: workingHourToUTC(date, dayHours.openTime, timezone),
    end,
    lookupEnd: millisToIso(isoToMillis(end) + bufferTimeInMins * 60_000),
  };
}

/**
 * The free slots of one day. Both the free slots and the available dates come
 * from here, so a date is offered exactly when it has a slot to pick.
 *
 * Slots are consecutive blocks of duration plus buffer from the start of the
 * working hours. The buffer is kept after a slot, before whatever comes next.
 *
 * The grid never moves: `earliestStartMs` only drops the slots before it. So a
 * slot offered a few minutes ago is still on the grid when the booking arrives,
 * and the API can refuse any start that is not one of these.
 */
export function findFreeSlots(input: FreeSlotsInput): TimeRange[] {
  const { date, timezone, dayHours, bufferTimeInMins } = input;
  if (!dayHours.enabled) return [];

  const window = workingWindow(date, dayHours, timezone, bufferTimeInMins);
  const openMs = isoToMillis(window.start);
  const closeMs = isoToMillis(window.end);
  const lookupEndMs = isoToMillis(window.lookupEnd);
  const durationMs = input.durationInMins * 60_000;
  const bufferMs = bufferTimeInMins * 60_000;

  const weekDay = getWeekDay(date);
  const breaks = input.breaks
    .filter((brk) => brk.day === weekDay)
    .map((brk) => ({
      startTime: workingHourToUTC(date, brk.startTime, timezone),
      endTime: workingHourToUTC(date, brk.endTime, timezone),
    }));
  const blocked = [...input.blocked, ...toBlockedTimes(breaks)].filter(
    ({ startMs, endMs }) => startMs < lookupEndMs && endMs > openMs,
  );

  const slots: TimeRange[] = [];
  if (durationMs <= 0) return slots;
  let startMs = openMs;
  while (startMs + durationMs <= closeMs) {
    const slotStart = startMs;
    const slotEnd = startMs + durationMs;
    // Strict, so a slot may touch a blocked time: a 10:00 break allows 9:30–10:00.
    const isBlocked = blocked.some(
      (time) => slotStart < time.endMs && slotEnd + bufferMs > time.startMs,
    );
    if (!isBlocked && slotStart >= input.earliestStartMs)
      slots.push({
        startTime: millisToIso(slotStart),
        endTime: millisToIso(slotEnd),
      });
    startMs += durationMs + bufferMs;
  }
  return slots;
}

/** Why a team member can't take a booking at a time, apart from other bookings. */
export type UnavailableReason = 'outside_working_hours' | 'break' | 'time_off';

export interface AvailabilityInput {
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  timezone: string; // IANA timezone the working hours and breaks are in
  workingHours: Record<string, { enabled: boolean; openTime: string; closeTime: string }>; // by lowercase weekday, local 'HH:mm'
  breaks: { day: string; startTime: string; endTime: string }[]; // of any weekday, in local 'HH:mm'
  timeOff: BlockedTime[];
}

/**
 * The reasons a time is outside a team member's availability; empty when it is
 * inside. Follows the same rules as `findFreeSlots`, without the buffer: the
 * time must fit in the working hours of the day it starts on, and may touch a
 * break or time off but not overlap it.
 */
export function findUnavailableReasons(input: AvailabilityInput): UnavailableReason[] {
  const { timezone } = input;
  const startMs = isoToMillis(input.startTime);
  const endMs = isoToMillis(input.endTime);
  const overlaps = (time: BlockedTime) => startMs < time.endMs && endMs > time.startMs;

  const date = formatIsoInTimezone(input.startTime, timezone, 'yyyy-MM-dd');
  const weekDay = getWeekDay(date);
  const dayHours = input.workingHours[weekDay];

  const reasons: UnavailableReason[] = [];

  // A time that runs past midnight ends after closing, so it is outside too
  const insideWorkingHours =
    !!dayHours?.enabled &&
    startMs >= isoToMillis(workingHourToUTC(date, dayHours.openTime, timezone)) &&
    endMs <= isoToMillis(workingHourToUTC(date, dayHours.closeTime, timezone));
  if (!insideWorkingHours) reasons.push('outside_working_hours');

  const breaks = toBlockedTimes(
    input.breaks
      .filter((brk) => brk.day === weekDay)
      .map((brk) => ({
        startTime: workingHourToUTC(date, brk.startTime, timezone),
        endTime: workingHourToUTC(date, brk.endTime, timezone),
      })),
  );
  if (breaks.some(overlaps)) reasons.push('break');

  if (input.timeOff.some(overlaps)) reasons.push('time_off');

  return reasons;
}
