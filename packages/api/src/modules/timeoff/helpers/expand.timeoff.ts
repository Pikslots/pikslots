import { formatIsoInTimezone, workingHourToUTC } from '@pikslots/datetime';
import type { Slot } from '@pikslots/domain';

export interface ExpandableTimeoff {
  startDateTime: string; // ISO 8601 UTC
  endDateTime: string; // ISO 8601 UTC
  allDay: boolean;
}

/**
 * The time a time off blocks: its own hours, or for an all-day one, from the
 * start of its first day to the end of its last day in `timezone`.
 */
export function expandTimeoff(
  timeoff: ExpandableTimeoff,
  timezone: string,
): Slot {
  const { startDateTime, endDateTime, allDay } = timeoff;
  if (!allDay) return { startTime: startDateTime, endTime: endDateTime };

  const firstDay = formatIsoInTimezone(startDateTime, timezone, 'yyyy-MM-dd');
  const lastDay = formatIsoInTimezone(endDateTime, timezone, 'yyyy-MM-dd');
  return {
    startTime: workingHourToUTC(firstDay, '00:00', timezone),
    endTime: workingHourToUTC(lastDay, '24:00', timezone),
  };
}
