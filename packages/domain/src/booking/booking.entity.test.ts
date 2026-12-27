import { describe, it, expect } from 'vitest';
import { Booking } from './booking.entity';

function buildBooking() {
  return Booking.create({
    id: 'booking_1',
    bookingId: 'BK0000001',
    bookingStartTime: '2026-06-16T15:00:00.000Z',
    bookingEndTime: '2026-06-16T15:45:00.000Z',
    businessId: 'biz_1',
    serviceId: 'service_1',
    userId: 'user_1',
    serviceSnapshot: { title: 'Haircut', durationInMins: 45, cost: 2500, colorCode: '#000000' },
    customerId: 'customer_1',
    createdBy: 'user_1',
    label: 'confirmed',
    notes: null,
  });
}

function edit(booking: Booking, changes: Partial<Parameters<Booking['update']>[0]> = {}) {
  return booking.update({
    bookingStartTime: booking.bookingStartTime,
    bookingEndTime: booking.bookingEndTime,
    serviceId: booking.serviceId,
    customerId: booking.customerId,
    userId: booking.userId!,
    updatedBy: 'user_1',
    ...changes,
  });
}

describe('Booking.hasCustomerFacingChangesFrom', () => {
  it('is false when nothing the customer sees changed', () => {
    const booking = buildBooking();
    expect(edit(booking).hasCustomerFacingChangesFrom(booking)).toBe(false);
    expect(
      edit(booking, { label: 'no-show', notes: 'Called ahead' }).hasCustomerFacingChangesFrom(
        booking,
      ),
    ).toBe(false);
    expect(edit(booking, { customerId: 'customer_2' }).hasCustomerFacingChangesFrom(booking)).toBe(
      false,
    );
  });

  it('ignores how the times are written', () => {
    const booking = buildBooking();
    const resent = edit(booking, { bookingStartTime: '2026-06-16T15:00:00Z' });
    expect(resent.hasCustomerFacingChangesFrom(booking)).toBe(false);
  });

  it.each([
    ['start time', { bookingStartTime: '2026-06-16T15:15:00.000Z' }],
    ['end time', { bookingEndTime: '2026-06-16T16:00:00.000Z' }],
    ['service', { serviceId: 'service_2' }],
    ['team member', { userId: 'user_2' }],
  ])('is true when the %s changed', (_, changes) => {
    const booking = buildBooking();
    expect(edit(booking, changes).hasCustomerFacingChangesFrom(booking)).toBe(true);
  });
});

describe('Booking.isReviewable', () => {
  const afterEnd = new Date('2026-06-16T16:00:00.000Z');
  const withLabel = (label: string | null) => edit(buildBooking(), { label });

  it('is true for an ended booking labelled Completed', () => {
    expect(withLabel('Completed').isReviewable(afterEnd)).toBe(true);
  });

  it('ignores case and surrounding spaces in the label', () => {
    expect(withLabel('  completed ').isReviewable(afterEnd)).toBe(true);
  });

  it.each(['Confirmed', 'Pending', 'Cancelled', 'No Show', null])(
    'is false when the label is %s',
    (label) => {
      expect(withLabel(label).isReviewable(afterEnd)).toBe(false);
    },
  );

  it('is false before the booking has ended', () => {
    expect(withLabel('Completed').isReviewable(new Date('2026-06-16T15:30:00.000Z'))).toBe(false);
  });

  it('is false once the booking is deleted', () => {
    expect(withLabel('Completed').softDelete('user_1').isReviewable(afterEnd)).toBe(false);
  });
});

describe('Booking.update service snapshot', () => {
  const beardTrim = { title: 'Beard trim', durationInMins: 20, cost: 1200, colorCode: '#ff0000' };

  it('replaces the snapshot when a new one is given', () => {
    const booking = buildBooking();
    const updated = edit(booking, { serviceId: 'service_2', serviceSnapshot: beardTrim });
    expect(updated.serviceSnapshot).toEqual(beardTrim);
  });

  it('keeps the old snapshot when none is given', () => {
    const booking = buildBooking();
    expect(edit(booking).serviceSnapshot).toEqual(booking.serviceSnapshot);
  });
});

describe('Booking.changedOnlyPriceOrDurationFrom', () => {
  const snapshotWith = (booking: Booking, changes: { cost?: number; durationInMins?: number }) => ({
    ...booking.serviceSnapshot,
    ...changes,
  });

  it.each([
    ['price', { cost: 3000 }],
    ['duration', { durationInMins: 60 }],
    ['price and duration', { cost: 3000, durationInMins: 60 }],
  ])('is true when only the %s changed', (_, changes) => {
    const booking = buildBooking();
    const updated = edit(booking, { serviceSnapshot: snapshotWith(booking, changes) });
    expect(updated.changedOnlyPriceOrDurationFrom(booking)).toBe(true);
  });

  it('is false when nothing changed', () => {
    const booking = buildBooking();
    expect(edit(booking).changedOnlyPriceOrDurationFrom(booking)).toBe(false);
  });

  it.each([
    ['start time', { bookingStartTime: '2026-06-16T16:00:00.000Z' }],
    ['service', { serviceId: 'service_2' }],
    ['customer', { customerId: 'customer_2' }],
    ['team member', { userId: 'user_2' }],
    ['label', { label: 'pending' }],
    ['notes', { notes: 'Bring photos' }],
  ])('is false when the %s also changed', (_, changes) => {
    const booking = buildBooking();
    const updated = edit(booking, {
      ...changes,
      serviceSnapshot: snapshotWith(booking, { cost: 3000 }),
    });
    expect(updated.changedOnlyPriceOrDurationFrom(booking)).toBe(false);
  });
});
