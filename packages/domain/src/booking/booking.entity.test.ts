import { describe, it, expect } from 'vitest';
import { Booking, type BookingStatus } from './booking.entity';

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
    status: 'confirmed',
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

describe('Booking.hasStarted', () => {
  it('is false until the start time', () => {
    expect(buildBooking().hasStarted(new Date('2026-06-16T14:59:59.999Z'))).toBe(false);
  });

  it('is true from the start time on', () => {
    expect(buildBooking().hasStarted(new Date('2026-06-16T15:00:00.000Z'))).toBe(true);
    expect(buildBooking().hasStarted(new Date('2026-06-17T00:00:00.000Z'))).toBe(true);
  });
});

describe('Booking.hasCustomerFacingChangesFrom', () => {
  it('is false when nothing the customer sees changed', () => {
    const booking = buildBooking();
    expect(edit(booking).hasCustomerFacingChangesFrom(booking)).toBe(false);
    expect(
      edit(booking, { status: 'no_show', notes: 'Called ahead' }).hasCustomerFacingChangesFrom(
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
  const withStatus = (status: BookingStatus) => edit(buildBooking(), { status });

  it.each(['completed', 'confirmed', 'pending'] as const)(
    'is true for an ended booking that is %s',
    (status) => {
      expect(withStatus(status).isReviewable(afterEnd)).toBe(true);
    },
  );

  it.each(['cancelled', 'no_show'] as const)('is false when the booking is %s', (status) => {
    expect(withStatus(status).isReviewable(afterEnd)).toBe(false);
  });

  it('is false before the booking has ended', () => {
    expect(withStatus('completed').isReviewable(new Date('2026-06-16T15:30:00.000Z'))).toBe(false);
  });

  it('is false once the booking is deleted', () => {
    expect(withStatus('completed').softDelete('user_1').isReviewable(afterEnd)).toBe(false);
  });
});

describe('Booking status', () => {
  it('is confirmed when none is given', () => {
    const { status: _status, ...rest } = buildBooking().toProps();
    expect(Booking.create({ ...rest }).status).toBe('confirmed');
  });

  it.each([
    ['pending', 'confirmed', true],
    ['cancelled', 'confirmed', true],
    ['confirmed', 'confirmed', false],
    ['completed', 'confirmed', false],
    ['no_show', 'confirmed', false],
    ['pending', 'completed', false],
    ['cancelled', 'pending', false],
  ] as const)('from %s to %s is newly confirmed: %s', (from, to, expected) => {
    const previous = edit(buildBooking(), { status: from });
    expect(edit(previous, { status: to }).isNewlyConfirmedFrom(previous)).toBe(expected);
  });

  it('keeps the status when an edit leaves it out', () => {
    expect(edit(buildBooking()).status).toBe('confirmed');
  });

  it.each([
    ['pending', true],
    ['confirmed', true],
    ['completed', true],
    ['cancelled', false],
    ['no_show', false],
  ] as const)('a %s booking blocks its slot: %s', (status, blocks) => {
    expect(edit(buildBooking(), { status }).blocksSlot()).toBe(blocks);
  });

  it('cancelByCustomer keeps the booking and frees its slot', () => {
    const cancelled = buildBooking().cancelByCustomer();
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.isCancelled()).toBe(true);
    expect(cancelled.isDeleted).toBe(false);
    expect(cancelled.blocksSlot()).toBe(false);
    expect(cancelled.updatedBy).toBe('customer_1');
  });

  describe('who cancelled it', () => {
    it('is nobody while the booking is not cancelled', () => {
      const booking = buildBooking();
      expect(booking.cancelledAt).toBeNull();
      expect(booking.cancelledBy).toBeNull();
      expect(booking.cancelledByUserId).toBeNull();
    });

    it('is the customer when they cancel from their booking link', () => {
      const cancelled = buildBooking().cancelByCustomer();
      expect(cancelled.cancelledBy).toBe('customer');
      expect(cancelled.cancelledByUserId).toBeNull();
      expect(cancelled.cancelledAt).toEqual(cancelled.updatedAt);
    });

    it('is the team member whose edit sets the status to cancelled', () => {
      const cancelled = edit(buildBooking(), { status: 'cancelled', updatedBy: 'user_2' });
      expect(cancelled.cancelledBy).toBe('team');
      expect(cancelled.cancelledByUserId).toBe('user_2');
      expect(cancelled.cancelledAt).toEqual(cancelled.updatedAt);
    });

    it('is kept when a cancelled booking is edited by someone else', () => {
      const cancelled = buildBooking().cancelByCustomer();
      const edited = edit(cancelled, { notes: 'Called to apologise', updatedBy: 'user_2' });
      expect(edited.cancelledBy).toBe('customer');
      expect(edited.cancelledByUserId).toBeNull();
      expect(edited.cancelledAt).toEqual(cancelled.cancelledAt);
      expect(edited.updatedBy).toBe('user_2');
    });

    it.each(['pending', 'confirmed', 'no_show'] as const)(
      'is cleared when the booking becomes %s again',
      (status) => {
        const active = edit(buildBooking().cancelByCustomer(), { status });
        expect(active.cancelledAt).toBeNull();
        expect(active.cancelledBy).toBeNull();
        expect(active.cancelledByUserId).toBeNull();
      },
    );

    it('is the creator when the booking is recorded as cancelled from the start', () => {
      const { status: _status, ...rest } = buildBooking().toProps();
      const cancelled = Booking.create({ ...rest, status: 'cancelled' });
      expect(cancelled.cancelledBy).toBe('team');
      expect(cancelled.cancelledByUserId).toBe('user_1');
      expect(cancelled.cancelledAt).toEqual(cancelled.createdAt);
    });
  });

  describe('canHaveStatus', () => {
    const start = '2026-06-16T15:00:00.000Z';
    const beforeStart = new Date('2026-06-16T14:59:00.000Z');
    const atStart = new Date(start);

    it.each(['completed', 'no_show'] as const)('refuses %s before the start', (status) => {
      expect(Booking.canHaveStatus(status, start, beforeStart)).toBe(false);
      expect(Booking.canHaveStatus(status, start, atStart)).toBe(true);
    });

    it.each(['pending', 'confirmed', 'cancelled'] as const)(
      'allows %s before the start',
      (status) => {
        expect(Booking.canHaveStatus(status, start, beforeStart)).toBe(true);
      },
    );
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
    ['status', { status: 'pending' as const }],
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
