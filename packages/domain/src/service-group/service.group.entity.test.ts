import { describe, it, expect } from 'vitest';
import { ServiceGroup } from './service.group.entity';

// Reading is open to every role that can sign in, but only inside their own business.
describe('ServiceGroup.canViewServiceGroup', () => {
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
    expect(ServiceGroup.canViewServiceGroup(role, isPartOfSameBusiness)).toBe(expected);
  });
});
