import { describe, expect, it } from 'bun:test';
import { joinPhone, phoneDigits } from './phone';

describe('phoneDigits', () => {
	it('drops the separators people type', () => {
		expect(phoneDigits('(555) 000-00.00')).toBe('5550000000');
	});

	it('keeps other characters so validation can refuse them', () => {
		expect(phoneDigits('555abc')).toBe('555abc');
	});
});

describe('joinPhone', () => {
	it('keeps the plus sign of the calling code', () => {
		expect(joinPhone('+1', '555 000 0000')).toBe('+1 5550000000');
	});

	it('returns an empty string when no number was typed', () => {
		expect(joinPhone('+44', '')).toBe('');
		expect(joinPhone('+44', '   ')).toBe('');
	});
});
