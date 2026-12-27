import { RRule } from 'rrule';

const WEEKDAY = '(?:MO|TU|WE|TH|FR|SA|SU)';
const PLAIN_DAYS = new RegExp(`^${WEEKDAY}(?:,${WEEKDAY})*$`);
const NUMBERED_DAY = `(?:-?[1-5])?${WEEKDAY}`; // e.g. 1MO, the first Monday
const NUMBERED_DAYS = new RegExp(`^${NUMBERED_DAY}(?:,${NUMBERED_DAY})*$`);
const UNTIL = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/;
const POSITIVE_NUMBER = /^[1-9]\d{0,2}$/;
const FREQUENCIES = {
  DAILY: RRule.DAILY,
  WEEKLY: RRule.WEEKLY,
  MONTHLY: RRule.MONTHLY,
  YEARLY: RRule.YEARLY,
} as const;

export interface RecurrenceRule {
  freq: number;
  interval: number;
  count: number | null;
  days: string[];
  until: { iso: string; isUtc: boolean } | null;
}

/**
 * Reads the part of RFC 5545 that time off supports: FREQ (daily to yearly),
 * INTERVAL, BYDAY, and either COUNT or UNTIL. Null for anything else, so a
 * rule we can't apply is refused instead of being half applied.
 */
export function parseRecurrence(rule: string): RecurrenceRule | null {
  const parts = new Map<string, string>();
  for (const part of rule.split(';')) {
    const [key, value, ...rest] = part.split('=');
    if (!value || rest.length > 0 || parts.has(key)) return null;
    parts.set(key, value);
  }

  const known = ['FREQ', 'INTERVAL', 'BYDAY', 'COUNT', 'UNTIL'];
  if ([...parts.keys()].some((key) => !known.includes(key))) return null;

  const freq = parts.get('FREQ') ?? '';
  if (!Object.hasOwn(FREQUENCIES, freq)) return null;

  const interval = parts.get('INTERVAL') ?? '1';
  if (!POSITIVE_NUMBER.test(interval)) return null;

  const count = parts.get('COUNT');
  if (count !== undefined && !POSITIVE_NUMBER.test(count)) return null;

  const days = parts.get('BYDAY');
  const allowedDays =
    freq === 'MONTHLY' || freq === 'YEARLY' ? NUMBERED_DAYS : PLAIN_DAYS;
  if (days !== undefined && !allowedDays.test(days)) return null;

  const untilValue = parts.get('UNTIL');
  if (untilValue !== undefined && count !== undefined) return null;
  const until = untilValue === undefined ? null : parseUntil(untilValue);
  if (untilValue !== undefined && !until) return null;

  return {
    freq: FREQUENCIES[freq as keyof typeof FREQUENCIES],
    interval: Number(interval),
    count: count === undefined ? null : Number(count),
    days: days?.split(',') ?? [],
    until,
  };
}

export function isSupportedRecurrence(rule: unknown): boolean {
  return typeof rule === 'string' && parseRecurrence(rule) !== null;
}

function parseUntil(value: string): RecurrenceRule['until'] {
  const match = UNTIL.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, utc] = match;
  // a plain date includes that whole day
  const time = hour ? `${hour}:${minute}:${second}` : '23:59:59';
  const iso = `${year}-${month}-${day}T${time}.000Z`;
  const parsed = new Date(iso);
  // 31 Feb would otherwise roll over to March
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== iso)
    return null;
  return { iso, isUtc: utc === 'Z' };
}
