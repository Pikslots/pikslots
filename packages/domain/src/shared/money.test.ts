import { describe, expect, it } from 'vitest';
import {
  amountFromNumber,
  fromMinorUnits,
  isValidAmount,
  percentOf,
  subtractAmounts,
  toMinorUnits,
} from './money';

describe('money', () => {
  it('converts between decimal strings and minor units', () => {
    expect(toMinorUnits('1500.5')).toBe(150050);
    expect(fromMinorUnits(150050)).toBe('1500.50');
    expect(amountFromNumber(0.1 + 0.2)).toBe('0.30');
    expect(subtractAmounts('100.00', '33.33')).toBe('66.67');
  });

  it('rejects anything that is not an amount', () => {
    expect(isValidAmount('-1')).toBe(false);
    expect(isValidAmount('1.234')).toBe(false);
    expect(isValidAmount('1e3')).toBe(false);
    expect(isValidAmount('10.5')).toBe(true);
  });

  it('works out a percentage, rounding half up to the kopeck', () => {
    expect(percentOf('1000.00', 30)).toBe('300.00');
    expect(percentOf('99.99', 50)).toBe('50.00');
    expect(percentOf('10.00', 33.33)).toBe('3.33');
  });
});
