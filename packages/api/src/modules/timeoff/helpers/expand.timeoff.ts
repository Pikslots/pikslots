import {
  formatIsoInTimezone,
  isoToMillis,
  workingHourToUTC,
} from '@pikslots/datetime';
import type { Slot, UserTimeoff } from '@pikslots/domain';
import { RRule } from 'rrule';
import { parseRecurrence, type RecurrenceRule } from './recurrence';

const DAY_MS = 86_400_000;

/**
 * The times a time off blocks between `rangeStart` and `rangeEnd` (UTC ISO),
 * with every repeat worked out.
 *
 * Repeats are counted on the local clock of the time off's own zone, so
 * "Fridays at 14:00" stays at 14:00 when the clocks change. An all-day time
 * off covers whole local days, its last day included. A rule that can't be
 * read blocks the first occurrence only.
 */
export function expandTimeoff(
  timeoff: UserTimeoff,
  rangeStart: string,
  rangeEnd: string,
): Slot[] {
  const zone = isValidZone(timeoff.timeZone) ? timeoff.timeZone : 'UTC';
  let start = toLocalClock(timeoff.startDateTime, zone);
  let end = toLocalClock(timeoff.endDateTime, zone);
  if (timeoff.allDay) {
    start = startOfDay(start);
    end = startOfDay(end) + DAY_MS;
  }
  const starts = new Set([start]); // the first one counts even if BYDAY skips it
  const rule = timeoff.recurrence ? parseRecurrence(timeoff.recurrence) : null;
  if (rule) {
    // a day of margin each side covers clock changes; exact overlap is checked below
    const from = toLocalClock(rangeStart, zone) - (end - start) - DAY_MS;
    const to = toLocalClock(rangeEnd, zone) + DAY_MS;
    for (const repeat of repeatsBetween(rule, start, from, to, zone))
      starts.add(repeat);
  }

  const rangeStartMs = isoToMillis(rangeStart);
  const rangeEndMs = isoToMillis(rangeEnd);
  return [...starts]
    .map((occurrence) =>
      // the stored times are exact, also in the hour repeated when clocks go back
      occurrence === start && !timeoff.allDay
        ? { startTime: timeoff.startDateTime, endTime: timeoff.endDateTime }
        : {
            startTime: fromLocalClock(occurrence, zone),
            endTime: fromLocalClock(occurrence + (end - start), zone),
          },
    )
    .filter(
      (slot) =>
        isoToMillis(slot.startTime) < rangeEndMs &&
        isoToMillis(slot.endTime) > rangeStartMs,
    );
}

function repeatsBetween(
  rule: RecurrenceRule,
  start: number,
  from: number,
  to: number,
  zone: string,
): number[] {
  if (to < start) return [];
  const until = rule.until
    ? rule.until.isUtc
      ? toLocalClock(rule.until.iso, zone)
      : Date.parse(rule.until.iso)
    : to;
  const byweekday = rule.days.map((day) => {
    const weekday = RRule[day.slice(-2) as 'MO'];
    const position = parseInt(day, 10); // the 1 in 1MO; NaN for a plain MO
    return Number.isNaN(position) ? weekday : weekday.nth(position);
  });

  return new RRule({
    freq: rule.freq,
    interval: rule.interval,
    count: rule.count,
    byweekday: byweekday.length ? byweekday : null,
    dtstart: new Date(start),
    until: new Date(Math.min(until, to)),
  })
    .between(new Date(from), new Date(to), true)
    .map((date) => date.getTime());
}

/** The local date and time of an instant, held as if it were UTC. */
function toLocalClock(iso: string, zone: string): number {
  return Date.parse(formatIsoInTimezone(iso, zone, "yyyy-MM-dd'T'HH:mm:ss'Z'"));
}

function fromLocalClock(clock: number, zone: string): string {
  const [date, time] = new Date(clock).toISOString().split('T');
  return workingHourToUTC(date, time.slice(0, 8), zone);
}

// changing the time to midnight start 00:00
function startOfDay(clock: number): number {
  return Math.floor(clock / DAY_MS) * DAY_MS;
}

function isValidZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
