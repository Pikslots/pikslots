import { describe, expect, it } from 'vitest';
import type { UserRole } from '../user';
import { comparableCustomerPhone, Customer, normalizeCustomerEmail } from './customer.entity';

describe('Customer.canImportExportCustomers', () => {
  it('allows a Platform Owner for any business', () => {
    expect(Customer.canImportExportCustomers('Platform Owner', false)).toBe(true);
    expect(Customer.canImportExportCustomers('Platform Owner', true)).toBe(true);
  });

  it('allows a Business Owner for their own business only', () => {
    expect(Customer.canImportExportCustomers('Business Owner', true)).toBe(true);
    expect(Customer.canImportExportCustomers('Business Owner', false)).toBe(false);
  });

  it.each<UserRole>(['Admin', 'Enhanced', 'Standard', 'No Access'])(
    'denies %s, even in their own business',
    (role) => {
      expect(Customer.canImportExportCustomers(role, true)).toBe(false);
    },
  );
});

describe('normalizeCustomerEmail', () => {
  it('trims and lower-cases, and turns empty into null', () => {
    expect(normalizeCustomerEmail(' Cara@Example.COM ')).toBe('cara@example.com');
    expect(normalizeCustomerEmail('   ')).toBeNull();
    expect(normalizeCustomerEmail(null)).toBeNull();
    expect(normalizeCustomerEmail(undefined)).toBeNull();
  });
});

describe('comparableCustomerPhone', () => {
  it('keeps the digits and a leading plus', () => {
    expect(comparableCustomerPhone('+1 (555) 010-0100')).toBe('+15550100100');
    expect(comparableCustomerPhone(' +1-555-010-0100 ')).toBe('+15550100100');
    expect(comparableCustomerPhone('0300 1110001')).toBe('03001110001');
  });

  it('tells a number with a country code from one without', () => {
    expect(comparableCustomerPhone('+15550100')).not.toBe(comparableCustomerPhone('15550100'));
  });

  it('turns a phone without digits into null', () => {
    expect(comparableCustomerPhone('')).toBeNull();
    expect(comparableCustomerPhone('n/a')).toBeNull();
    expect(comparableCustomerPhone(null)).toBeNull();
  });
});
