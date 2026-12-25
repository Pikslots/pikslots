import { SIGNING_PURPOSES } from './signing.key';
import { TEST_SIGNING_SECRET, testSigningKeys } from './signing.key.testing';

describe('SigningKeyService', () => {
  it('derives a different key for each purpose', () => {
    const keys = testSigningKeys();
    const hex = SIGNING_PURPOSES.map((p) =>
      (keys.keyFor(p) as Buffer).toString('hex'),
    );
    expect(new Set(hex).size).toBe(SIGNING_PURPOSES.length);
  });

  it('derives the same key from the same secret every time', () => {
    for (const purpose of SIGNING_PURPOSES)
      expect(testSigningKeys().keyFor(purpose)).toEqual(
        testSigningKeys().keyFor(purpose),
      );
  });

  it('derives different keys from a different secret', () => {
    const other = testSigningKeys({
      TOKEN_SIGNING_SECRET: 'another-signing-secret-0123456789abcdef',
    });
    for (const purpose of SIGNING_PURPOSES)
      expect(other.keyFor(purpose)).not.toEqual(
        testSigningKeys().keyFor(purpose),
      );
  });

  it('never uses the secret itself as a key', () => {
    for (const purpose of SIGNING_PURPOSES)
      expect(
        (testSigningKeys().keyFor(purpose) as Buffer).toString('utf8'),
      ).not.toBe(TEST_SIGNING_SECRET);
  });

  it('uses an old per-purpose secret while it is set, for that purpose only', () => {
    const keys = testSigningKeys({ REVIEW_TOKEN_SECRET: 'old-review-secret' });
    expect(keys.keyFor('review')).toBe('old-review-secret');
    expect(keys.isLegacy('review')).toBe(true);
    expect(keys.keyFor('invite')).toEqual(testSigningKeys().keyFor('invite'));
    expect(keys.isLegacy('invite')).toBe(false);
  });

  it.each([
    ['INVITE_JWT_SECRET', 'invite'],
    ['REVIEW_TOKEN_SECRET', 'review'],
    ['MANAGE_BOOKING_TOKEN_SECRET', 'manage_booking'],
  ] as const)('uses %s for %s', (variable, purpose) => {
    const keys = testSigningKeys({ [variable]: 'old-secret' });
    expect(keys.keyFor(purpose)).toBe('old-secret');
  });

  it('ignores an old secret set to an empty value', () => {
    const keys = testSigningKeys({ INVITE_JWT_SECRET: '' });
    expect(keys.isLegacy('invite')).toBe(false);
  });

  it('refuses to start without TOKEN_SIGNING_SECRET', () => {
    expect(() => testSigningKeys({ TOKEN_SIGNING_SECRET: undefined })).toThrow(
      /TOKEN_SIGNING_SECRET/,
    );
  });

  it('refuses to start with a TOKEN_SIGNING_SECRET under 32 bytes', () => {
    expect(() =>
      testSigningKeys({ TOKEN_SIGNING_SECRET: 'a'.repeat(31) }),
    ).toThrow(/at least 32 bytes/);
    expect(() =>
      testSigningKeys({ TOKEN_SIGNING_SECRET: 'a'.repeat(32) }),
    ).not.toThrow();
  });
});
