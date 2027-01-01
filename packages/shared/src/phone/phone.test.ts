import { describe, expect, test } from 'bun:test';
import { isCallingCode, isEmptyOrPhoneNumber, isPhoneNumber } from './phone';

describe('isPhoneNumber', () => {
  test.each([
    '+12025551234',
    '+1 5550000000',
    '+1 (555) 123-4567',
    '555.123.4567',
    '3001234567',
    ' 123456 ',
  ])('accepts %j', (value) => {
    expect(isPhoneNumber(value)).toBe(true);
  });

  test.each([
    'call me',
    'not a phone',
    '555-CALL-NOW',
    '12345',
    '+1234567890123456',
    '++15551234567',
    '555 1234 ext 2',
    '',
    '   ',
  ])('refuses %j', (value) => {
    expect(isPhoneNumber(value)).toBe(false);
  });
});

describe('isEmptyOrPhoneNumber', () => {
  test('accepts no phone', () => {
    expect(isEmptyOrPhoneNumber('')).toBe(true);
    expect(isEmptyOrPhoneNumber(null)).toBe(true);
    expect(isEmptyOrPhoneNumber(undefined)).toBe(true);
  });

  test('checks a phone that is there', () => {
    expect(isEmptyOrPhoneNumber('+1 5550000000')).toBe(true);
    expect(isEmptyOrPhoneNumber('anything')).toBe(false);
  });
});

describe('isCallingCode', () => {
  test.each(['+1', '+44', '+971', '+1684'])('accepts %j', (value) => {
    expect(isCallingCode(value)).toBe(true);
  });

  test.each(['1', '+', '+0', '+12345', 'US', ''])('refuses %j', (value) => {
    expect(isCallingCode(value)).toBe(false);
  });
});
