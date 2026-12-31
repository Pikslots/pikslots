import { describe, expect, test } from 'bun:test';
import { bookingStatusAllowedAt, bookingStatusFreesSlot } from './statuses';

const NOW = new Date('2026-06-16T12:00:00.000Z');
const EARLIER = new Date('2026-06-16T11:00:00.000Z');
const LATER = new Date('2026-06-16T13:00:00.000Z');

describe('bookingStatusAllowedAt', () => {
	test.each(['completed', 'no_show'] as const)('%s needs a booking that has started', (status) => {
		expect(bookingStatusAllowedAt(status, LATER, NOW)).toBe(false);
		expect(bookingStatusAllowedAt(status, EARLIER, NOW)).toBe(true);
		expect(bookingStatusAllowedAt(status, NOW, NOW)).toBe(true);
	});

	test.each(['pending', 'confirmed', 'cancelled'] as const)('%s is allowed any time', (status) => {
		expect(bookingStatusAllowedAt(status, LATER, NOW)).toBe(true);
		expect(bookingStatusAllowedAt(status, EARLIER, NOW)).toBe(true);
	});

	test('offers every status while no time is picked', () => {
		expect(bookingStatusAllowedAt('completed', null, NOW)).toBe(true);
	});
});

describe('bookingStatusFreesSlot', () => {
	test('is true only for cancelled and no-show', () => {
		expect(bookingStatusFreesSlot('cancelled')).toBe(true);
		expect(bookingStatusFreesSlot('no_show')).toBe(true);
		expect(bookingStatusFreesSlot('pending')).toBe(false);
		expect(bookingStatusFreesSlot('confirmed')).toBe(false);
		expect(bookingStatusFreesSlot('completed')).toBe(false);
	});
});
