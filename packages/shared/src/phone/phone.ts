export const PHONE_MIN_DIGITS = 6;
export const PHONE_MAX_DIGITS = 15; // the most E.164 allows, calling code included

const PHONE_CHARACTERS = /^\+?[\d\s().-]+$/;
const CALLING_CODE = /^\+[1-9]\d{0,3}$/;

/**
 * Whether `value` reads as a phone number: digits, an optional leading "+",
 * and the spaces, brackets, dots and dashes people type between them, with
 * 6 to 15 digits in all. "+1 (555) 123-4567" passes; "call me" does not.
 */
export function isPhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!PHONE_CHARACTERS.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '').length;
  return digits >= PHONE_MIN_DIGITS && digits <= PHONE_MAX_DIGITS;
}

/** Whether a phone field can be saved as is: empty (no phone), or `isPhoneNumber`. */
export function isEmptyOrPhoneNumber(value: string | null | undefined): boolean {
  return !value?.trim() || isPhoneNumber(value);
}

/** Whether `value` is a calling code such as "+1" or "+971". */
export function isCallingCode(value: string): boolean {
  return CALLING_CODE.test(value.trim());
}
