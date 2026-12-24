/**
 * Money is kept as a decimal string with two places, e.g. "1500.00", the way
 * YooKassa sends and takes it. Arithmetic is done in whole minor units
 * (kopecks), never in floats.
 */

const AMOUNT_PATTERN = /^\d{1,13}(\.\d{1,2})?$/;

/** Whether `value` is a non-negative amount with at most two decimal places. */
export function isValidAmount(value: string): boolean {
  return AMOUNT_PATTERN.test(value);
}

/** "1500.5" → 150050. Throws on anything that isn't an amount. */
export function toMinorUnits(value: string): number {
  if (!isValidAmount(value)) throw new Error(`Not an amount: "${value}"`);
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** 150050 → "1500.50". */
export function fromMinorUnits(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0)
    throw new Error(`Not an amount in minor units: ${minor}`);
  const whole = Math.trunc(minor / 100);
  const fraction = String(minor % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}

/** A price stored as a number (e.g. a service's `cost`) as an amount string. */
export function amountFromNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) throw new Error(`Not a price: ${value}`);
  return fromMinorUnits(Math.round(value * 100));
}

export function addAmounts(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) + toMinorUnits(b));
}

/** a − b. Throws if the result would be negative. */
export function subtractAmounts(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

export function compareAmounts(a: string, b: string): number {
  return toMinorUnits(a) - toMinorUnits(b);
}

/** Normalises "1500" or "1500.5" to "1500.00" / "1500.50". */
export function normalizeAmount(value: string): string {
  return fromMinorUnits(toMinorUnits(value));
}

/**
 * The share of `amount` given by `percent` (0–100, up to two decimals), rounded
 * half up to the kopeck.
 */
export function percentOf(amount: string, percent: number): string {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100)
    throw new Error(`Not a percentage: ${percent}`);
  // percent has at most two decimals: work in hundredths of a percent
  const basisPoints = Math.round(percent * 100);
  const minor = toMinorUnits(amount);
  return fromMinorUnits(Math.floor((minor * basisPoints + 5_000) / 10_000));
}
