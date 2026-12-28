/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { browserTimezone, getTimezones, isValidTimezone, timezoneLabel } from './timezone';

describe('getTimezones', () => {
	test('lists IANA zones sorted, with UTC included', () => {
		const zones = getTimezones();
		expect(zones).toContain('Asia/Karachi');
		expect(zones).toContain('America/New_York');
		expect(zones).toContain('UTC');
		expect(zones).toEqual([...zones].sort());
		expect(new Set(zones).size).toBe(zones.length);
	});
});

describe('timezoneLabel', () => {
	test('shows the zone with its offset and spaces for underscores', () => {
		expect(timezoneLabel('Asia/Karachi')).toBe('Asia/Karachi (GMT+5)');
		expect(timezoneLabel('America/New_York')).toMatch(/^America\/New York \(GMT-[45]\)$/);
	});

	test('falls back to the name when the zone is unknown', () => {
		expect(timezoneLabel('Asia/Karachy')).toBe('Asia/Karachy');
	});
});

describe('isValidTimezone', () => {
	test('accepts IANA zones and UTC', () => {
		expect(isValidTimezone('Asia/Karachi')).toBe(true);
		expect(isValidTimezone('UTC')).toBe(true);
	});

	test('rejects typos, offsets and empty values', () => {
		expect(isValidTimezone('Asia/Karachy')).toBe(false);
		expect(isValidTimezone('GMT+5')).toBe(false);
		expect(isValidTimezone('+05:00')).toBe(false);
		expect(isValidTimezone('')).toBe(false);
	});
});

describe('browserTimezone', () => {
	test('returns a valid zone', () => {
		expect(isValidTimezone(browserTimezone())).toBe(true);
	});
});
