import { describe, it, expect } from 'vitest';
import { ClassSession, type CreateClassSessionInput } from './class.session.entity';

function input(overrides: Partial<CreateClassSessionInput> = {}): CreateClassSessionInput {
  return {
    id: '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
    sessionRef: 'CS0000001',
    businessId: 'business-1',
    classId: 'class-1',
    userId: 'user-1',
    title: 'Yoga',
    colorCode: '#0d9488',
    cost: 1500,
    durationInMins: 60,
    seats: 2,
    startTime: '2026-12-16T15:00:00.000Z',
    endTime: '2026-12-16T16:00:00.000Z',
    guestCustomerIds: ['customer-1', 'customer-2'],
    createdBy: 'user-1',
    ...overrides,
  };
}

function created(overrides: Partial<CreateClassSessionInput> = {}): ClassSession {
  const result = ClassSession.create(input(overrides));
  if (!result.ok) throw new Error(`expected ok, got ${result.error.kind}`);
  return result.value;
}

describe('ClassSession.isCancelled', () => {
  it.each(['Cancelled', 'cancelled', ' canceled ', 'CANCELLED'])(
    'is cancelled by the label "%s", stored as "Cancelled"',
    (label) => {
      const session = created({ label });

      expect(session.label).toBe('Cancelled');
      expect(session.isCancelled).toBe(true);
    },
  );

  it.each([null, 'Confirmed', 'Not cancelled'])('is not cancelled by %s', (label) => {
    const session = created({ label });

    expect(session.label).toBe(label);
    expect(session.isCancelled).toBe(false);
  });
});

describe('ClassSession.create', () => {
  it('creates a session with audit defaults', () => {
    const session = created();

    expect(session.title).toBe('Yoga');
    expect(session.guestCount).toBe(2);
    expect(session.label).toBeNull();
    expect(session.isDeleted).toBe(false);
    expect(session.updatedBy).toBe('user-1');
  });

  it('allows guests up to the seat count', () => {
    expect(ClassSession.create(input({ seats: 2 })).ok).toBe(true);
  });

  it('rejects more guests than seats with seats_exceeded', () => {
    const result = ClassSession.create(
      input({ seats: 2, guestCustomerIds: ['customer-1', 'customer-2', 'customer-3'] }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatchObject({ kind: 'seats_exceeded', guests: 3, seats: 2 });
  });

  it('allows a session with no guests', () => {
    expect(created({ guestCustomerIds: [] }).guestCount).toBe(0);
  });

  it('drops duplicate guests before counting seats', () => {
    const session = created({
      seats: 1,
      guestCustomerIds: ['customer-1', 'customer-1'],
    });

    expect(session.guestCustomerIds).toEqual(['customer-1']);
  });

  it('throws when times are not UTC', () => {
    expect(() => ClassSession.create(input({ startTime: '2026-12-16T15:00:00+05:00' }))).toThrow(
      /startTime/,
    );
  });

  it('throws when the end is not after the start', () => {
    expect(() =>
      ClassSession.create(
        input({ startTime: '2026-12-16T16:00:00.000Z', endTime: '2026-12-16T16:00:00.000Z' }),
      ),
    ).toThrow(/endTime must be after startTime/);
  });
});

describe('ClassSession.update', () => {
  const base = () => created();
  const change = (session: ClassSession, overrides: Record<string, unknown> = {}) =>
    session.update({
      userId: session.userId,
      cost: session.cost,
      durationInMins: session.durationInMins,
      seats: session.seats,
      startTime: session.startTime,
      endTime: session.endTime,
      guestCustomerIds: [...session.guestCustomerIds],
      updatedBy: 'user-2',
      ...overrides,
    });

  it('keeps the title and class, and stamps the editor', () => {
    const result = change(base(), { seats: 5 });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe('Yoga');
    expect(result.value.classId).toBe('class-1');
    expect(result.value.seats).toBe(5);
    expect(result.value.updatedBy).toBe('user-2');
  });

  it('rejects lowering seats below the guest count', () => {
    const result = change(base(), { seats: 1 });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('seats_exceeded');
  });

  it('keeps label, notes and video link when omitted, and clears them with null', () => {
    const session = created({ label: 'Confirmed', notes: 'Bring a mat', videoLink: null });

    const kept = change(session);
    const cleared = change(session, { label: null, notes: null });

    expect(kept.ok && kept.value.label).toBe('Confirmed');
    expect(kept.ok && kept.value.notes).toBe('Bring a mat');
    expect(cleared.ok && cleared.value.label).toBeNull();
    expect(cleared.ok && cleared.value.notes).toBeNull();
  });

  it('reports reschedules and guest changes against the previous version', () => {
    const before = base();
    const result = change(before, {
      startTime: '2026-12-16T17:00:00.000Z',
      endTime: '2026-12-16T18:00:00.000Z',
      guestCustomerIds: ['customer-2', 'customer-3'],
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.isRescheduledFrom(before)).toBe(true);
    expect(result.value.guestsAddedSince(before)).toEqual(['customer-3']);
    expect(result.value.guestsRemovedSince(before)).toEqual(['customer-1']);
  });

  it('does not report a reschedule when only guests change', () => {
    const before = base();
    const result = change(before, { guestCustomerIds: ['customer-1'] });

    expect(result.ok && result.value.isRescheduledFrom(before)).toBe(false);
  });
});

describe('ClassSession.hasStarted', () => {
  it('is true from the start time on', () => {
    const session = created();
    const start = Date.parse(session.startTime);

    expect(session.hasStarted(new Date(start - 1))).toBe(false);
    expect(session.hasStarted(new Date(start))).toBe(true);
  });
});

describe('ClassSession.softDelete', () => {
  it('marks the session deleted by the caller', () => {
    const deleted = created().softDelete('user-9');

    expect(deleted.isDeleted).toBe(true);
    expect(deleted.deletedBy).toBe('user-9');
    expect(deleted.deletedAt).toBeInstanceOf(Date);
  });
});

describe('ClassSession.createUniqueSessionRef', () => {
  it('builds a CS-prefixed 9 character reference', () => {
    expect(ClassSession.createUniqueSessionRef('0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b')).toMatch(
      /^CS[0-9A-Z]{7}$/,
    );
  });
});

// ── Permissions ───────────────────────────────────────────────────────────────
//
// create / view / edit: same as bookings. `isSelf` = caller is the provider.
// delete: Platform Owner anywhere, Business Owner / Admin in their business.

describe('ClassSession.canCreateClassSession', () => {
  it.each([
    ['Platform Owner', false, false, true],
    ['Business Owner', true, false, true],
    ['Business Owner', false, false, false],
    ['Admin', true, false, true],
    ['Admin', false, true, false],
    ['Enhanced', true, false, true],
    ['Enhanced', false, false, false],
    ['Standard', true, true, true],
    ['Standard', true, false, false],
    ['Standard', false, true, false],
    ['No Access', true, true, false],
  ] as const)('%s (sameBusiness=%s, isSelf=%s) → %s', (role, same, self, expected) => {
    expect(ClassSession.canCreateClassSession(role, same, self)).toBe(expected);
    expect(ClassSession.canEditClassSession(role, same, self)).toBe(expected);
    expect(ClassSession.canViewClassSessions(role, same, self)).toBe(expected);
  });
});

describe('ClassSession.canDeleteClassSession', () => {
  it.each([
    ['Platform Owner', false, true],
    ['Business Owner', true, true],
    ['Business Owner', false, false],
    ['Admin', true, true],
    ['Admin', false, false],
    ['Enhanced', true, false],
    ['Standard', true, false],
    ['No Access', true, false],
  ] as const)('%s (sameBusiness=%s) → %s', (role, same, expected) => {
    expect(ClassSession.canDeleteClassSession(role, same)).toBe(expected);
  });
});
