import { m } from '$lib/paraglide/messages';

/** `custom` is a rule set through the API that the dialogs can't build. */
export type TimeoffRepeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

const RULES: Record<Exclude<TimeoffRepeat, 'none' | 'custom'>, string> = {
	daily: 'FREQ=DAILY',
	weekly: 'FREQ=WEEKLY',
	monthly: 'FREQ=MONTHLY',
	yearly: 'FREQ=YEARLY'
};

export const TIMEOFF_REPEATS: TimeoffRepeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

/** The rule to save. `current` is the saved one, kept when the choice stays `custom`. */
export function repeatToRecurrence(
	repeat: TimeoffRepeat,
	current: string | null = null
): string | null {
	if (repeat === 'none') return null;
	if (repeat === 'custom') return current;
	return RULES[repeat];
}

export function recurrenceToRepeat(recurrence: string | null): TimeoffRepeat {
	if (!recurrence) return 'none';
	return TIMEOFF_REPEATS.find((repeat) => repeatToRecurrence(repeat) === recurrence) ?? 'custom';
}

export function repeatLabel(repeat: TimeoffRepeat): string {
	switch (repeat) {
		case 'none':
			return m.timeoff_repeat_none();
		case 'daily':
			return m.timeoff_repeat_daily();
		case 'weekly':
			return m.timeoff_repeat_weekly();
		case 'monthly':
			return m.timeoff_repeat_monthly();
		case 'yearly':
			return m.timeoff_repeat_yearly();
		case 'custom':
			return m.timeoff_repeat_custom();
	}
}
