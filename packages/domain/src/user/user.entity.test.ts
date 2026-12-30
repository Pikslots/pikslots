import { describe, it, expect } from 'vitest';
import { User } from './user.entity';
import type { UserRole } from './types';

// ── Edit permissions: canUpdateProfile / canUpdateAvatar / canUpdateWorkingHours ──
//
// Signature: (updaterRole, targetRole, isSelf, isPartOfSameBusiness)
// All three share one rule:
//   Self   → allowed for every role except No Access
//   Others → only roles below the updater's own, inside the same business
//            (Platform Owner: any business, never another Platform Owner)

type EditCheck = (
  updaterRole: UserRole,
  targetRole: UserRole,
  isSelf: boolean,
  isPartOfSameBusiness: boolean,
) => boolean;

const EDIT_CHECKS: [string, EditCheck][] = [
  ['canUpdateProfile', (...args) => User.canUpdateProfile(...args)],
  ['canUpdateAvatar', (...args) => User.canUpdateAvatar(...args)],
  ['canUpdateWorkingHours', (...args) => User.canUpdateWorkingHours(...args)],
];

describe.each(EDIT_CHECKS)('User.%s', (_, check) => {
  describe('editing someone else', () => {
    it.each<[UserRole, UserRole, boolean, boolean]>([
      // Platform Owner — any business, anyone below them
      ['Platform Owner', 'Business Owner', false, true],
      ['Platform Owner', 'Admin', false, true],
      ['Platform Owner', 'Standard', false, true],
      ['Platform Owner', 'No Access', false, true],
      ['Platform Owner', 'Platform Owner', false, false],
      // Business Owner — same business, below them
      ['Business Owner', 'Admin', true, true],
      ['Business Owner', 'Enhanced', true, true],
      ['Business Owner', 'Standard', true, true],
      ['Business Owner', 'No Access', true, true],
      ['Business Owner', 'Admin', false, false],
      ['Business Owner', 'Business Owner', true, false],
      ['Business Owner', 'Platform Owner', true, false],
      // Admin — same business, below them
      ['Admin', 'Enhanced', true, true],
      ['Admin', 'Standard', true, true],
      ['Admin', 'No Access', true, true],
      ['Admin', 'Enhanced', false, false],
      ['Admin', 'Admin', true, false],
      ['Admin', 'Business Owner', true, false],
      ['Admin', 'Platform Owner', true, false],
      // Enhanced / Standard / No Access — nobody else
      ['Enhanced', 'Standard', true, false],
      ['Standard', 'Standard', true, false],
      ['No Access', 'No Access', true, false],
    ])('%s editing %s (same business: %s) → %s', (updater, target, sameBusiness, expected) => {
      expect(check(updater, target, false, sameBusiness)).toBe(expected);
    });
  });

  describe('editing themselves', () => {
    it.each<[UserRole, boolean]>([
      ['Platform Owner', true],
      ['Business Owner', true],
      ['Admin', true],
      ['Enhanced', true],
      ['Standard', true],
      ['No Access', false],
    ])('%s → %s', (role, expected) => {
      expect(check(role, role, true, true)).toBe(expected);
    });
  });

  it('does not let a Business Owner edit a Platform Owner who switched into their business', () => {
    // a Platform Owner's businessId is the last business they switched to
    expect(check('Business Owner', 'Platform Owner', false, true)).toBe(false);
    expect(check('Admin', 'Platform Owner', false, true)).toBe(false);
  });
});

describe('User.canChangeRole', () => {
  it('lets a Business Owner move an Admin to Standard in their business', () => {
    expect(User.canChangeRole('Business Owner', 'Admin', 'Standard', false, true)).toBe(true);
  });

  it('lets an Admin move a Standard user to Enhanced in their business', () => {
    expect(User.canChangeRole('Admin', 'Standard', 'Enhanced', false, true)).toBe(true);
  });

  it('never lets anyone change their own role', () => {
    expect(User.canChangeRole('Standard', 'Standard', 'Enhanced', true, true)).toBe(false);
    expect(User.canChangeRole('Business Owner', 'Business Owner', 'Admin', true, true)).toBe(false);
  });

  it('blocks a role change on someone the updater cannot edit', () => {
    expect(User.canChangeRole('Business Owner', 'Platform Owner', 'Standard', false, true)).toBe(
      false,
    );
    expect(User.canChangeRole('Admin', 'Admin', 'Standard', false, true)).toBe(false);
  });

  it('blocks assigning a role the updater could not invite', () => {
    expect(User.canChangeRole('Admin', 'Standard', 'Admin', false, true)).toBe(false);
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

function withMode(
  mode: 'all' | 'focus' | 'none',
  role: Parameters<typeof User.create>[0]['role'] = 'Standard',
) {
  return buildUser({ role }).updateNotificationPreferences({
    notificationPreferences: { notificationMode: mode, soundEnabled: true, soundType: 'chime' },
    updatedBy: 'user_1',
  });
}

describe('User.wantsBookingNotification', () => {
  it.each(['Business Owner', 'Admin'] as const)(
    'all → %s is notified for every booking',
    (role) => {
      expect(withMode('all', role).wantsBookingNotification({ isAssignee: false })).toBe(true);
      expect(withMode('all', role).wantsBookingNotification({ isAssignee: true })).toBe(true);
    },
  );

  it.each(['Standard', 'Enhanced'] as const)(
    'all → %s is only notified for bookings assigned to them',
    (role) => {
      expect(withMode('all', role).wantsBookingNotification({ isAssignee: false })).toBe(false);
      expect(withMode('all', role).wantsBookingNotification({ isAssignee: true })).toBe(true);
    },
  );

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

  it('is true for Platform Owners, in the business they are currently in', () => {
    expect(buildUser({ role: 'Platform Owner' }).isNotifiable).toBe(true);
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

// ── canManageUser (ban / delete) ───────────────────────────────────────────────

describe('User.canManageUser', () => {
  it('lets a Platform Owner manage any non-Platform-Owner user in any business', () => {
    expect(User.canManageUser('Platform Owner', 'Business Owner', false, false)).toBe(true);
    expect(User.canManageUser('Platform Owner', 'Standard', false, false)).toBe(true);
  });

  it('never lets a Platform Owner manage another Platform Owner', () => {
    expect(User.canManageUser('Platform Owner', 'Platform Owner', false, false)).toBe(false);
  });

  it('lets a Business Owner manage lower roles in the same business only', () => {
    expect(User.canManageUser('Business Owner', 'Admin', false, true)).toBe(true);
    expect(User.canManageUser('Business Owner', 'Admin', false, false)).toBe(false);
    expect(User.canManageUser('Business Owner', 'Business Owner', false, true)).toBe(false);
  });

  it('lets an Admin manage Enhanced, Standard and No Access in the same business only', () => {
    expect(User.canManageUser('Admin', 'Standard', false, true)).toBe(true);
    expect(User.canManageUser('Admin', 'Admin', false, true)).toBe(false);
    expect(User.canManageUser('Admin', 'Business Owner', false, true)).toBe(false);
  });

  it('never lets Enhanced, Standard or No Access manage anyone', () => {
    expect(User.canManageUser('Enhanced', 'Standard', false, true)).toBe(false);
    expect(User.canManageUser('Standard', 'No Access', false, true)).toBe(false);
    expect(User.canManageUser('No Access', 'No Access', false, true)).toBe(false);
  });

  it('never lets anyone manage themselves', () => {
    expect(User.canManageUser('Platform Owner', 'Business Owner', true, true)).toBe(false);
    expect(User.canManageUser('Business Owner', 'Admin', true, true)).toBe(false);
  });
});

// ── suspend / softDelete ───────────────────────────────────────────────────────

describe('User.suspend and User.softDelete', () => {
  const user = User.create({
    id: 'u-1',
    username: 'jane',
    password: 'hashed',
    businessId: 'b-1',
    name: { firstName: 'Jane', lastName: 'Doe' },
    email: 'jane@example.com',
    role: 'Standard',
    status: 'active',
    bookingUrl: 'jane-doe',
    createdBy: 'owner-1',
  });

  it('starts out neither suspended nor deleted', () => {
    expect(user.status).toBe('active');
    expect(user.suspendedReason).toBeNull();
    expect(user.isDeleted).toBe(false);
  });

  it('suspend sets status, reason and actor without mutating the original', () => {
    const suspended = user.suspend({ reason: 'Spam', suspendedBy: 'owner-1' });

    expect(suspended.status).toBe('suspended');
    expect(suspended.suspendedReason).toBe('Spam');
    expect(suspended.updatedBy).toBe('owner-1');
    expect(suspended.isNotifiable).toBe(false);
    expect(user.status).toBe('active');
  });

  it('unsuspend returns an accepted user to active and clears the reason', () => {
    const restored = user
      .acceptInvite('hashed', 'u-1')
      .suspend({ reason: 'Spam', suspendedBy: 'owner-1' })
      .unsuspend('owner-1');

    expect(restored.status).toBe('active');
    expect(restored.suspendedReason).toBeNull();
    expect(restored.updatedBy).toBe('owner-1');
  });

  it('unsuspend returns a user who never accepted their invite to invited', () => {
    const restored = user.suspend({ reason: null, suspendedBy: 'owner-1' }).unsuspend('owner-1');

    expect(restored.status).toBe('invited');
  });

  it('softDelete flags the user as deleted and records the actor', () => {
    const deleted = user.softDelete('owner-1');

    expect(deleted.isDeleted).toBe(true);
    expect(deleted.deletedBy).toBe('owner-1');
    expect(deleted.deletedAt).toBeInstanceOf(Date);
    expect(deleted.isNotifiable).toBe(false);
    expect(user.isDeleted).toBe(false);
  });
});

describe('User invite links: resendInvite and isCurrentInvite', () => {
  const base = {
    id: 'u-2',
    username: 'sam',
    password: '',
    businessId: 'b-1',
    name: { firstName: 'Sam', lastName: 'Lee' },
    email: 'sam@example.com',
    role: 'Standard' as const,
    bookingUrl: 'sam-lee',
    createdBy: 'owner-1',
  };

  it('keeps the link id of a new invited user', () => {
    const user = User.create({ ...base, inviteTokenId: 'link-1' });

    expect(user.inviteTokenId).toBe('link-1');
    expect(user.isCurrentInvite('link-1')).toBe(true);
  });

  it('stores no link id for a user who does not start out invited', () => {
    const user = User.create({ ...base, status: 'active', inviteTokenId: 'link-1' });

    expect(user.inviteTokenId).toBeNull();
  });

  it('resendInvite replaces the link id, so the older link is refused', () => {
    const user = User.create({ ...base, inviteTokenId: 'link-1' });

    const resent = user.resendInvite('link-2', 'owner-1');

    expect(resent.inviteTokenId).toBe('link-2');
    expect(resent.isCurrentInvite('link-1')).toBe(false);
    expect(resent.isCurrentInvite('link-2')).toBe(true);
    expect(resent.isCurrentInvite(undefined)).toBe(false);
    expect(user.inviteTokenId).toBe('link-1');
  });

  it('accepts any link for a user invited before link ids were tracked', () => {
    const legacy = User.create(base);

    expect(legacy.inviteTokenId).toBeNull();
    expect(legacy.isCurrentInvite(undefined)).toBe(true);
    expect(legacy.isCurrentInvite('anything')).toBe(true);
  });
});

// Reading is open to every role that can sign in, but only inside their own business.
describe('User.canViewBusinessUsers', () => {
  it.each([
    ['Platform Owner', true, true],
    ['Platform Owner', false, true],
    ['Business Owner', true, true],
    ['Business Owner', false, false],
    ['Admin', true, true],
    ['Admin', false, false],
    ['Enhanced', true, true],
    ['Enhanced', false, false],
    ['Standard', true, true],
    ['Standard', false, false],
    ['No Access', true, false],
    ['No Access', false, false],
  ] as const)('%s, same business %s -> %s', (role, isPartOfSameBusiness, expected) => {
    expect(User.canViewBusinessUsers(role, isPartOfSameBusiness)).toBe(expected);
  });
});
