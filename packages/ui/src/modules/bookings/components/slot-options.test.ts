import { describe, expect, it } from 'bun:test';
import { slotOptions, type Slot } from './slot-options';

const slot = (hour: number): Slot => ({
	startTime: `2027-01-04T${String(hour).padStart(2, '0')}:00:00.000Z`,
	endTime: `2027-01-04T${String(hour + 1).padStart(2, '0')}:00:00.000Z`
});
const none: Slot = { startTime: '', endTime: '' };
const starts = (list: Slot[]) => list.map((s) => s.startTime);

describe('slotOptions', () => {
	it('puts the current time in its place among the free slots', () => {
		const options = slotOptions([slot(9), slot(11), slot(12)], slot(10));

		expect(starts(options)).toEqual(starts([slot(9), slot(10), slot(11), slot(12)]));
	});

	it('does not list the current time twice when it is also a free slot', () => {
		expect(slotOptions([slot(9), slot(10)], slot(10))).toHaveLength(2);
	});

	it('sorts free slots that arrive out of order', () => {
		expect(starts(slotOptions([slot(11), slot(9)], none))).toEqual(starts([slot(9), slot(11)]));
	});

	it('lists only the free slots when no time is chosen yet', () => {
		expect(slotOptions([slot(9)], none)).toEqual([slot(9)]);
	});

	it('drops slots without a valid start time', () => {
		expect(slotOptions([{ startTime: 'not a date', endTime: '' }, slot(9)], none)).toEqual([
			slot(9)
		]);
	});
});
