import { describe, it, expect } from 'vitest';
import { User } from './user.entity';

// ── canUpdateWorkingHours permission matrix ────────────────────────────────────
//
// Signature: canUpdateWorkingHours(updaterRole, isSelf, isPartOfSameBusiness)
//
// ┌────────────────┬─────────┬──────────────────────┬────────┐
// │ Role           │ isSelf  │ isPartOfSameBusiness  │ Result │
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ Platform Owner │ false   │ false                 │ true   │ ← unrestricted
// │ Platform Owner │ true    │ false                 │ true   │ ← unrestricted
// │ Platform Owner │ false   │ true                  │ true   │ ← unrestricted
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ Business Owner │ false   │ true                  │ true   │ ← same business
// │ Business Owner │ true    │ true                  │ true   │ ← same business (self)
// │ Business Owner │ false   │ false                 │ false  │ ← different business
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ Admin          │ false   │ true                  │ true   │ ← same business
// │ Admin          │ true    │ true                  │ true   │ ← same business (self)
// │ Admin          │ false   │ false                 │ false  │ ← different business
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ Enhanced       │ true    │ false                 │ true   │ ← self only
// │ Enhanced       │ false   │ true                  │ false  │ ← cannot manage others
// │ Enhanced       │ false   │ false                 │ false  │ ← cannot manage others
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ Standard       │ true    │ false                 │ true   │ ← self only
// │ Standard       │ false   │ true                  │ false  │ ← cannot manage others
// │ Standard       │ false   │ false                 │ false  │ ← cannot manage others
// ├────────────────┼─────────┼──────────────────────┼────────┤
// │ No Access      │ true    │ false                 │ false  │ ← never allowed
// │ No Access      │ false   │ true                  │ false  │ ← never allowed
// │ No Access      │ false   │ false                 │ false  │ ← never allowed
// └────────────────┴─────────┴──────────────────────┴────────┘

describe('User.canUpdateWorkingHours', () => {
  // ── Platform Owner ──────────────────────────────────────────────────────────

  describe('Platform Owner', () => {
    it('can update any user (isSelf=false, different business)', () => {
      expect(User.canUpdateWorkingHours('Platform Owner', false, false)).toBe(true);
    });

    it('can update any user (isSelf=true)', () => {
      expect(User.canUpdateWorkingHours('Platform Owner', true, false)).toBe(true);
    });

    it('can update any user (same business)', () => {
      expect(User.canUpdateWorkingHours('Platform Owner', false, true)).toBe(true);
    });
  });

  // ── Business Owner ──────────────────────────────────────────────────────────

  describe('Business Owner', () => {
    it('can update a user in the same business', () => {
      expect(User.canUpdateWorkingHours('Business Owner', false, true)).toBe(true);
    });

    it('cannot update a user in a different business', () => {
      expect(User.canUpdateWorkingHours('Business Owner', false, false)).toBe(false);
    });

    it('can update self within the same business', () => {
      expect(User.canUpdateWorkingHours('Business Owner', true, true)).toBe(true);
    });
  });

  // ── Admin ───────────────────────────────────────────────────────────────────

  describe('Admin', () => {
    it('can update a user in the same business', () => {
      expect(User.canUpdateWorkingHours('Admin', false, true)).toBe(true);
    });

    it('cannot update a user in a different business', () => {
      expect(User.canUpdateWorkingHours('Admin', false, false)).toBe(false);
    });

    it('can update self within the same business', () => {
      expect(User.canUpdateWorkingHours('Admin', true, true)).toBe(true);
    });
  });

  // ── Enhanced ────────────────────────────────────────────────────────────────

  describe('Enhanced', () => {
    it('can update self', () => {
      expect(User.canUpdateWorkingHours('Enhanced', true, false)).toBe(true);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateWorkingHours('Enhanced', false, true)).toBe(false);
    });

    it('cannot update another user in a different business', () => {
      expect(User.canUpdateWorkingHours('Enhanced', false, false)).toBe(false);
    });
  });

  // ── Standard ────────────────────────────────────────────────────────────────

  describe('Standard', () => {
    it('can update self', () => {
      expect(User.canUpdateWorkingHours('Standard', true, false)).toBe(true);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateWorkingHours('Standard', false, true)).toBe(false);
    });

    it('cannot update another user in a different business', () => {
      expect(User.canUpdateWorkingHours('Standard', false, false)).toBe(false);
    });
  });

  // ── No Access ───────────────────────────────────────────────────────────────

  describe('No Access', () => {
    it('cannot update self', () => {
      expect(User.canUpdateWorkingHours('No Access', true, false)).toBe(false);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateWorkingHours('No Access', false, true)).toBe(false);
    });

    it('cannot update any user', () => {
      expect(User.canUpdateWorkingHours('No Access', false, false)).toBe(false);
    });
  });
});

// ── canUpdateProfile permission matrix ──────────────────────────────────────

describe('User.canUpdateProfile', () => {
  describe('Platform Owner', () => {
    it('can update any user (isSelf=false, different business)', () => {
      expect(User.canUpdateProfile('Platform Owner', false, false)).toBe(true);
    });

    it('can update any user (isSelf=true)', () => {
      expect(User.canUpdateProfile('Platform Owner', true, false)).toBe(true);
    });

    it('can update any user (same business)', () => {
      expect(User.canUpdateProfile('Platform Owner', false, true)).toBe(true);
    });
  });

  describe('Business Owner', () => {
    it('can update a user in the same business', () => {
      expect(User.canUpdateProfile('Business Owner', false, true)).toBe(true);
    });

    it('cannot update a user in a different business', () => {
      expect(User.canUpdateProfile('Business Owner', false, false)).toBe(false);
    });

    it('can update self within the same business', () => {
      expect(User.canUpdateProfile('Business Owner', true, true)).toBe(true);
    });
  });

  describe('Admin', () => {
    it('can update a user in the same business', () => {
      expect(User.canUpdateProfile('Admin', false, true)).toBe(true);
    });

    it('cannot update a user in a different business', () => {
      expect(User.canUpdateProfile('Admin', false, false)).toBe(false);
    });

    it('can update self within the same business', () => {
      expect(User.canUpdateProfile('Admin', true, true)).toBe(true);
    });
  });

  describe('Enhanced', () => {
    it('can update self', () => {
      expect(User.canUpdateProfile('Enhanced', true, false)).toBe(true);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateProfile('Enhanced', false, true)).toBe(false);
    });

    it('cannot update another user in a different business', () => {
      expect(User.canUpdateProfile('Enhanced', false, false)).toBe(false);
    });
  });

  describe('Standard', () => {
    it('can update self', () => {
      expect(User.canUpdateProfile('Standard', true, false)).toBe(true);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateProfile('Standard', false, true)).toBe(false);
    });

    it('cannot update another user in a different business', () => {
      expect(User.canUpdateProfile('Standard', false, false)).toBe(false);
    });
  });

  describe('No Access', () => {
    it('cannot update self', () => {
      expect(User.canUpdateProfile('No Access', true, false)).toBe(false);
    });

    it('cannot update another user in the same business', () => {
      expect(User.canUpdateProfile('No Access', false, true)).toBe(false);
    });

    it('cannot update any user', () => {
      expect(User.canUpdateProfile('No Access', false, false)).toBe(false);
    });
  });
});

describe('User.canSwitchBusiness', () => {
  it('allows the Platform Owner', () => {
    expect(User.canSwitchBusiness('Platform Owner')).toBe(true);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard', 'No Access'] as const)(
    'rejects %s',
    (role) => {
      expect(User.canSwitchBusiness(role)).toBe(false);
    },
  );
});

// ── Booking notification preferences ──────────────────────────────────────────

function buildUser(overrides: Partial<Parameters<typeof User.create>[0]> = {}) {
  return User.create({
    id: 'user_1',
    username: 'jordan',
    password: 'hashed',
    businessId: 'biz_1',
    name: { firstName: 'Jordan', lastName: 'Lee' },
    email: 'jordan@example.com',
    role: 'Standard',
    status: 'active',
    bookingUrl: 'jordan',
    createdBy: 'system',
    ...overrides,
  });
}

function withMode(mode: 'all' | 'focus' | 'none') {
  return buildUser().updateNotificationPreferences({
    notificationPreferences: { notificationMode: mode, soundEnabled: true, soundType: 'chime' },
    updatedBy: 'user_1',
  });
}

describe('User.wantsBookingNotification', () => {
  it('all → notified for every booking', () => {
    expect(withMode('all').wantsBookingNotification({ isAssignee: false })).toBe(true);
    expect(withMode('all').wantsBookingNotification({ isAssignee: true })).toBe(true);
  });

  it('focus → notified only for bookings assigned to them', () => {
    expect(withMode('focus').wantsBookingNotification({ isAssignee: false })).toBe(false);
    expect(withMode('focus').wantsBookingNotification({ isAssignee: true })).toBe(true);
  });

  it('none → never notified', () => {
    expect(withMode('none').wantsBookingNotification({ isAssignee: false })).toBe(false);
    expect(withMode('none').wantsBookingNotification({ isAssignee: true })).toBe(false);
  });
});

describe('User.isNotifiable', () => {
  it('is true for an active user who can log in', () => {
    expect(buildUser().isNotifiable).toBe(true);
  });

  it('is false for invited users', () => {
    expect(buildUser({ status: 'invited' }).isNotifiable).toBe(false);
  });

  it('is false for No Access users', () => {
    expect(buildUser({ role: 'No Access' }).isNotifiable).toBe(false);
  });

  it('is false for Platform Owners', () => {
    expect(buildUser({ role: 'Platform Owner' }).isNotifiable).toBe(false);
  });
});

describe('User.updateNotificationPreferences', () => {
  it('replaces preferences and stamps the audit fields', () => {
    const updated = withMode('focus');
    expect(updated.notificationPreferences).toEqual({
      notificationMode: 'focus',
      soundEnabled: true,
      soundType: 'chime',
    });
    expect(updated.updatedBy).toBe('user_1');
  });
});
