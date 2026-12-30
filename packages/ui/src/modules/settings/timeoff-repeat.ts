import { m } from '$lib/paraglide/messages';
import { intlLocale } from '$lib/i18n/locale';
import { parseDate, type DateValue } from '@internationalized/date';

/** `custom` is a rule set through the API that the dialogs can't build. */
export type TimeoffRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface TimeoffRepeatEnd {
	type: 'never' | 'on' | 'after';
	until: DateValue | null; // last day it can repeat on; null until one is picked
	count: number; // how many times it happens, the first one included
}

export const TIMEOFF_REPEATS: TimeoffRepeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

const MAX_COUNT = 999; // the most the API accepts
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const SIMPLE_RULE =
	/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;BYDAY=((?:-1|[1-4])(?:MO|TU|WE|TH|FR|SA|SU)))?(?:;UNTIL=(\d{8})|;COUNT=([1-9]\d{0,2}))?$/;

export function neverEnds(): TimeoffRepeatEnd {
	return { type: 'never', until: null, count: 1 };
}

/** The picked last day, or 3 months after the start when none fits. */
export function repeatUntil(end: TimeoffRepeatEnd, startDate: DateValue): DateValue {
	if (end.until && end.until.compare(startDate) >= 0) return end.until;
	return startDate.add({ months: 3 });
}

export function clampCount(count: number | null | undefined): number {
	return Math.min(MAX_COUNT, Math.max(1, Math.trunc(count ?? 1) || 1));
}

/** The rule to save. `current` is the saved one, kept when the choice stays `custom`. */
export function repeatToRecurrence(
	repeat: TimeoffRepeat,
	end: TimeoffRepeatEnd,
	startDate: DateValue,
	current: string | null = null
): string | null {
	if (repeat === 'none') return null;
	if (repeat === 'custom') return current;
	const day = repeat === 'monthly' ? `;BYDAY=${monthlyDay(startDate)}` : '';
	const rule = `FREQ=${repeat.toUpperCase()}${day}`;
	if (end.type === 'on')
		return `${rule};UNTIL=${repeatUntil(end, startDate).toString().replaceAll('-', '')}`;
	if (end.type === 'after') return `${rule};COUNT=${clampCount(end.count)}`;
	return rule;
}

/**
 * With a `startDate`, a monthly rule on any other day than the start's (e.g. on the 30th) is
 * `custom`, so saving the dialog doesn't move it to another day.
 */
export function recurrenceToRepeat(
	recurrence: string | null,
	startDate?: DateValue
): TimeoffRepeat {
	if (!recurrence) return 'none';
	const [, freq, day] = SIMPLE_RULE.exec(recurrence) ?? [];
	if (!freq || (day && freq !== 'MONTHLY')) return 'custom';
	if (freq === 'MONTHLY' && startDate && day !== monthlyDay(startDate)) return 'custom';
	return freq.toLowerCase() as TimeoffRepeat;
}

export function recurrenceToRepeatEnd(recurrence: string | null): TimeoffRepeatEnd {
	const [, , , until, count] = SIMPLE_RULE.exec(recurrence ?? '') ?? [];
	if (until) {
		const date = `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6)}`;
		return { ...neverEnds(), type: 'on', until: parseDate(date) };
	}
	if (count) return { ...neverEnds(), type: 'after', count: Number(count) };
	return neverEnds();
}

/** With a `startDate`, also names the day, e.g. "Weekly on Wednesday" or "Yearly on 30 Dec". */
export function repeatLabel(repeat: TimeoffRepeat, startDate?: DateValue): string {
	switch (repeat) {
		case 'none':
			return m.timeoff_repeat_none();
		case 'daily':
			return m.timeoff_repeat_daily();
		case 'weekly':
			return startDate
				? m.timeoff_repeat_weekly_on({ day: weekdayName(startDate) })
				: m.timeoff_repeat_weekly();
		case 'monthly':
			return startDate ? monthlyLabel(startDate) : m.timeoff_repeat_monthly();
		case 'yearly':
			return startDate
				? m.timeoff_repeat_yearly_on({ date: dayAndMonth(startDate) })
				: m.timeoff_repeat_yearly();
		case 'custom':
			return m.timeoff_repeat_custom();
	}
}

function weekdayName(date: DateValue): string {
	return date.toDate('UTC').toLocaleDateString(intlLocale(), { weekday: 'long', timeZone: 'UTC' });
}

function dayAndMonth(date: DateValue): string {
	return date
		.toDate('UTC')
		.toLocaleDateString(intlLocale('en-GB'), { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Which one of its weekday the date is in its month: 1 to 4, or -1 for the last. */
function weekOfMonth(date: DateValue): number {
	if (date.add({ days: 7 }).month !== date.month) return -1;
	return Math.ceil(date.day / 7);
}

/** The date's place in its month as a BYDAY value: 2WE for the second Wednesday, -1WE for the last. */
function monthlyDay(date: DateValue): string {
	return `${weekOfMonth(date)}${WEEKDAYS[date.toDate('UTC').getUTCDay()]}`;
}

function monthlyLabel(date: DateValue): string {
	const day = weekdayName(date);
	switch (weekOfMonth(date)) {
		case 1:
			return m.timeoff_repeat_monthly_first({ day });
		case 2:
			return m.timeoff_repeat_monthly_second({ day });
		case 3:
			return m.timeoff_repeat_monthly_third({ day });
		case 4:
			return m.timeoff_repeat_monthly_fourth({ day });
		default:
			return m.timeoff_repeat_monthly_last({ day });
	}
}
