import { describe, it, expect } from 'vitest';
import { ServiceUserAssignment } from './service.user.assignment.entity';
import type { UserRole } from '../user/types';

// Signature: (role, targetRole, isSelf, isPartOfSameBusiness)
// Self: any role except No Access, inside your own business. Others: only roles below yours, same business
// (Platform Owner: any business, never another Platform Owner).

type Check = (
  role: UserRole,
  targetRole: UserRole,
  isSelf: boolean,
  isPartOfSameBusiness: boolean,
) => boolean;

const CHECKS: [string, Check][] = [
  ['canAssignService', (...args) => ServiceUserAssignment.canAssignService(...args)],
  ['canRemoveService', (...args) => ServiceUserAssignment.canRemoveService(...args)],
];

describe.each(CHECKS)('ServiceUserAssignment.%s', (_, check) => {
  it.each<[UserRole, UserRole, boolean, boolean, boolean]>([
    // role, target, isSelf, sameBusiness, expected
    ['Business Owner', 'Platform Owner', false, true, false],
    ['Admin', 'Platform Owner', false, true, false],
    ['Admin', 'Business Owner', false, true, false],
    ['Admin', 'Admin', false, true, false],
    ['Business Owner', 'Standard', false, false, false],
    ['Enhanced', 'Standard', false, true, false],
    ['Platform Owner', 'Business Owner', false, false, true],
    ['Business Owner', 'Admin', false, true, true],
    ['Admin', 'Standard', false, true, true],
    ['Standard', 'Standard', true, true, true],
    ['Standard', 'Standard', true, false, false],
    ['No Access', 'No Access', true, true, false],
  ])('%s → %s (self: %s, same business: %s) → %s', (role, target, isSelf, same, expected) => {
    expect(check(role, target, isSelf, same)).toBe(expected);
  });
});
