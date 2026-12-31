import { describe, expect, test } from 'bun:test';
import { bookingCancelledByText, bookingStatusAllowedAt, bookingStatusFreesSlot } from './statuses';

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

describe('bookingCancelledByText', () => {
	const AT = '2026-06-16T12:00:00.000Z';
	const names = (userId: string) => (userId === 'user-1' ? 'Maya Chen' : undefined);

	test('is empty when the booking is not cancelled', () => {
		expect(bookingCancelledByText(null, names)).toBe('');
		expect(bookingCancelledByText(undefined, names)).toBe('');
	});

	test('is empty when who cancelled it was not recorded', () => {
		expect(bookingCancelledByText({ at: AT, by: null, userId: null }, names)).toBe('');
	});

	test('names the customer', () => {
		expect(bookingCancelledByText({ at: AT, by: 'customer', userId: null }, names)).toBe(
			'Cancelled by the customer'
		);
	});

	test('names the team member', () => {
		expect(bookingCancelledByText({ at: AT, by: 'team', userId: 'user-1' }, names)).toBe(
			'Cancelled by Maya Chen'
		);
	});

	test('says the team when the member is no longer known', () => {
		expect(bookingCancelledByText({ at: AT, by: 'team', userId: 'user-gone' }, names)).toBe(
			'Cancelled by the team'
		);
	});
});
