import { hkdfSync } from 'node:crypto';

export const SIGNING_PURPOSES = ['invite', 'review', 'manage_booking'] as const; // every kind of token the API signs, each with its own key

export type SigningPurpose = (typeof SIGNING_PURPOSES)[number];

export const MIN_SIGNING_SECRET_BYTES = 32;

const EXAMPLE_SIGNING_SECRETS = [
  'change-me-to-at-least-32-random-bytes-0123456789', // .env.example and the configuration docs
];

/**
 * True for a TOKEN_SIGNING_SECRET copied from an example rather than
 * generated: anyone who has read the example could sign links with it.
 */
export function isExampleSigningSecret(value: string): boolean {
  const secret = value.trim();
  return (
    EXAMPLE_SIGNING_SECRETS.includes(secret) ||
    secret.toLowerCase().includes('change-me')
  );
}

const KEY_BYTES = 32;

const SALT = 'pikslots-token-signing'; // fixed, so a secret always derives the same keys; changing it ends every link sent

/**
 * Checks TOKEN_SIGNING_SECRET is long enough. Throws on anything shorter,
 * so a weak secret stops the API at startup.
 */
export function parseSigningSecret(value: string | undefined): string {
  const secret = value?.trim() ?? '';
  if (Buffer.byteLength(secret, 'utf8') < MIN_SIGNING_SECRET_BYTES)
    throw new Error(
      `TOKEN_SIGNING_SECRET must be at least ${MIN_SIGNING_SECRET_BYTES} bytes (openssl rand -hex 32)`,
    );
  return secret;
}

/**
 * HKDF-SHA256 with the purpose as `info`: one secret gives an independent
 * key per token type, so a token signed for one purpose never verifies as
 * another, and a leaked key can't be used to find the secret or the others.
 */
export function deriveSigningKey(
  secret: string,
  purpose: SigningPurpose,
): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, SALT, purpose, KEY_BYTES));
}
