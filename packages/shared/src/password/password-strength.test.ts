import { describe, expect, it } from 'bun:test';
import { isTooSimplePassword } from './password-strength';

describe('isTooSimplePassword', () => {
  it('refuses one repeated character', () => {
    expect(isTooSimplePassword('aaaaaaaa')).toBe(true);
  });

  it('refuses a short repeated pattern', () => {
    expect(isTooSimplePassword('12121212')).toBe(true);
    expect(isTooSimplePassword('abcabcabc')).toBe(true);
  });

  it('accepts a password with four or more different characters', () => {
    expect(isTooSimplePassword('abcdabcd')).toBe(false);
    expect(isTooSimplePassword('password123')).toBe(false);
  });
});
