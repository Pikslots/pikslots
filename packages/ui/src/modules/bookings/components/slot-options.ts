export type Slot = { startTime: string; endTime: string };

const timeOf = (iso: string): number => (iso ? new Date(iso).getTime() : NaN);

/**
 * The slots to offer, in time order.
 * The booking's current time is added when it is not among the free slots,
 * so editing a booking can keep the time it already has.
 */
export function slotOptions(slots: Slot[], current: Slot): Slot[] {
	const list = slots.filter((slot) => !isNaN(timeOf(slot.startTime)));
	const hasCurrent = list.some((slot) => slot.startTime === current.startTime);
	if (!isNaN(timeOf(current.startTime)) && !hasCurrent) list.push(current);
	return list.sort((a, b) => timeOf(a.startTime) - timeOf(b.startTime));
}
