// Calling codes offered in the phone inputs, with the country shown next to each
export const COUNTRY_CODES = [
	{ code: '+1', country: 'US' },
	{ code: '+44', country: 'GB' },
	{ code: '+92', country: 'PK' },
	{ code: '+91', country: 'IN' },
	{ code: '+61', country: 'AU' },
	{ code: '+49', country: 'DE' },
	{ code: '+33', country: 'FR' },
	{ code: '+971', country: 'AE' },
	{ code: '+966', country: 'SA' }
] as const;

export const DEFAULT_COUNTRY_CODE = '+1';

/** The digits of a typed number, without the spaces, dashes, dots and brackets people add. */
export function phoneDigits(number: string): string {
	return number.replace(/[\s().-]/g, '');
}

/** Joins a calling code and a typed number as "+1 5550000000", or '' when no number was typed. */
export function joinPhone(countryCode: string, number: string): string {
	const digits = phoneDigits(number);
	return digits ? `${countryCode} ${digits}` : '';
}
