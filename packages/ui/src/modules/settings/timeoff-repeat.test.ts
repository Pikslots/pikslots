/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { parseDate } from '@internationalized/date';
import {
	clampCount,
	neverEnds,
	recurrenceToRepeat,
	recurrenceToRepeatEnd,
	repeatLabel,
	repeatToRecurrence
} from './timeoff-repeat';

const start = parseDate('2026-12-30');

test.each([
	'FREQ=DAILY',
	'FREQ=WEEKLY;UNTIL=20270330',
	'FREQ=MONTHLY;BYDAY=-1WE;COUNT=5',
	'FREQ=YEARLY'
])('%s is the same after loading and saving', (rule) => {
	const saved = repeatToRecurrence(
		recurrenceToRepeat(rule, start),
		recurrenceToRepeatEnd(rule),
		start
	);
	expect(saved).toBe(rule);
});

test('ends 3 months after the start when no date is picked', () => {
	const end = { ...neverEnds(), type: 'on' as const };
	expect(repeatToRecurrence('weekly', end, start)).toBe('FREQ=WEEKLY;UNTIL=20270330');
});

test('a rule the dialog cannot build is kept', () => {
	const rule = 'FREQ=WEEKLY;BYDAY=MO,FR';
	expect(recurrenceToRepeat(rule)).toBe('custom');
	expect(repeatToRecurrence('custom', neverEnds(), start, rule)).toBe(rule);
});

test('the count stays within what the API accepts', () => {
	expect([null, 0, -3, 2.7, 5000].map(clampCount)).toEqual([1, 1, 1, 2, 999]);
});

test.each([
	['2026-12-02', '1WE', 'Monthly on first Wednesday'],
	['2026-12-09', '2WE', 'Monthly on second Wednesday'],
	['2026-12-16', '3WE', 'Monthly on third Wednesday'],
	['2026-12-23', '4WE', 'Monthly on fourth Wednesday'],
	['2026-12-30', '-1WE', 'Monthly on last Wednesday'],
	['2027-02-24', '-1WE', 'Monthly on last Wednesday'] // the fourth, but also the last
])('monthly from %s repeats on %s', (date, day, label) => {
	const from = parseDate(date);
	expect(repeatToRecurrence('monthly', neverEnds(), from)).toBe(`FREQ=MONTHLY;BYDAY=${day}`);
	expect(repeatLabel('monthly', from)).toBe(label);
});

test('yearly names the date', () => {
	expect(repeatLabel('yearly', start)).toBe('Yearly on 30 Dec');
});

test('a monthly rule on another day than the start is kept', () => {
	expect(recurrenceToRepeat('FREQ=MONTHLY', start)).toBe('custom'); // on the 30th
	expect(recurrenceToRepeat('FREQ=MONTHLY;BYDAY=1WE', start)).toBe('custom');
	expect(recurrenceToRepeat('FREQ=WEEKLY;BYDAY=1WE', start)).toBe('custom');
});
