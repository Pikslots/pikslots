import { randomBytes } from 'node:crypto';
import { decrypt, encrypt, parseEncryptionKey } from './encryption';

describe('encryption', () => {
  const key = randomBytes(32);

  it('decrypts what it encrypted', () => {
    const sealed = encrypt('live_secret_key', key);
    expect(sealed).not.toContain('live_secret_key');
    expect(decrypt(sealed, key)).toBe('live_secret_key');
  });

  it('uses a fresh iv every time', () => {
    expect(encrypt('same', key)).not.toBe(encrypt('same', key));
  });

  it('refuses a changed value or the wrong key', () => {
    const sealed = encrypt('secret', key);
    const parts = sealed.split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => decrypt(parts.join('.'), key)).toThrow();
    expect(() => decrypt(sealed, randomBytes(32))).toThrow();
  });

  it('reads hex and base64 keys, and refuses short ones', () => {
    expect(parseEncryptionKey('ab'.repeat(32))).toHaveLength(32);
    expect(parseEncryptionKey(key.toString('base64'))).toEqual(key);
    expect(() => parseEncryptionKey('short')).toThrow();
  });
});
