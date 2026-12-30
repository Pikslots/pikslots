export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 100;
export const PASSWORD_MIN_DIFFERENT_CHARACTERS = 4;

/**
 * True for a password built from too few different characters, like
 * "aaaaaaaa" or "12121212". Checked when a password is chosen, never at login,
 * so an account with an older password can still sign in.
 */
export function isTooSimplePassword(password: string): boolean {
  return new Set(password).size < PASSWORD_MIN_DIFFERENT_CHARACTERS;
}
