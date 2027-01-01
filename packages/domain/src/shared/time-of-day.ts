import type { DayHours, WeekDay } from './types.ts';

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Whether `value` is a time on a 24-hour clock as 'HH:mm', from '00:00' to '23:59'. */
export function isTimeOfDay(value: unknown): value is string {
  return typeof value === 'string' && TIME_OF_DAY.test(value);
}

/**
 * Why a range within one day can't be saved, or null when it can: both ends
 * must be 'HH:mm' times and the end must come after the start. A range past
 * midnight (22:00–02:00) is refused: nothing that reads these ranges wraps.
 */
export function timeOfDayRangeProblem(startTime: string, endTime: string): string | null {
  if (!isTimeOfDay(startTime) || !isTimeOfDay(endTime))
    return 'Times must be between 00:00 and 23:59 in HH:mm format';
  if (endTime <= startTime) return 'The end time must be after the start time'; // 'HH:mm' strings sort like the times they hold
  return null;
}

/**
 * Why a week of opening or working hours can't be saved, or null when it
 * can: every day needs valid times, and a day that is on must close after it
 * opens. A day that is off keeps whatever times it had, as long as they are
 * valid, so turning it back on restores them.
 */
export function weekHoursProblem(hours: Partial<Record<WeekDay, DayHours>>): string | null {
  for (const [day, dayHours] of Object.entries(hours)) {
    if (!dayHours) continue;
    const name = day.charAt(0).toUpperCase() + day.slice(1);
    if (!isTimeOfDay(dayHours.openTime) || !isTimeOfDay(dayHours.closeTime))
      return `${name}: times must be between 00:00 and 23:59 in HH:mm format`;
    if (dayHours.enabled && dayHours.closeTime <= dayHours.openTime)
      return `${name}: the closing time must be after the opening time`;
  }
  return null;
}
