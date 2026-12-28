const FALLBACK_TIMEZONES = [
	'UTC',
	'America/New_York',
	'America/Chicago',
	'America/Denver',
	'America/Los_Angeles',
	'Europe/London',
	'Europe/Paris',
	'Asia/Tokyo',
	'Australia/Sydney'
];

/** Every IANA zone the runtime knows, sorted. `UTC` is added because some engines leave it out. */
export function getTimezones(): string[] {
	try {
		const zones = Intl.supportedValuesOf('timeZone') as string[];
		return [...new Set([...zones, 'UTC'])].sort();
	} catch {
		return [...FALLBACK_TIMEZONES].sort();
	}
}

/** The zone with its current offset, for example `Asia/Karachi (GMT+5)` */
export function timezoneLabel(tz: string): string {
	try {
		const formatter = new Intl.DateTimeFormat('en-US', {
			timeZone: tz,
			timeZoneName: 'shortOffset'
		});
		const parts = formatter.formatToParts(new Date());
		const offsetPart = parts.find((p) => p.type === 'timeZoneName');
		const offset = offsetPart ? offsetPart.value : '';
		return `${tz.replace(/_/g, ' ')} (${offset})`;
	} catch {
		return tz.replace(/_/g, ' ');
	}
}

/** Whether `tz` is an IANA zone name the runtime accepts. Offsets such as `GMT+5` are rejected. */
export function isValidTimezone(tz: string): boolean {
	if (!tz || !tz.includes('/')) return tz === 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

/** The browser's own zone, or `UTC` when it can't be read */
export function browserTimezone(): string {
	try {
		const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
		return tz && isValidTimezone(tz) ? tz : 'UTC';
	} catch {
		return 'UTC';
	}
}
