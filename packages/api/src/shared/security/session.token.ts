import { createHash, randomBytes } from 'node:crypto';

export interface IssuedSessionToken {
  token: string; // Goes in the `jid` cookie and nowhere else.
  tokenHash: string; // What the database and the cache keep.
}

/**
 * The `jid` cookie holds a random token, not the session id. Only the token's
 * SHA-256 is stored, so nothing the API returns or keeps (the session list, a
 * database row, a cache key) can be replayed as a cookie.
 */
export function issueSessionToken(): IssuedSessionToken {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
