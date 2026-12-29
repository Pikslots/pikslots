import { hashSessionToken, issueSessionToken } from './session.token';

describe('session token', () => {
  it('issues a different token every time', () => {
    const first = issueSessionToken();
    const second = issueSessionToken();

    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it('issues 256 bits of randomness, safe to put in a cookie', () => {
    const { token } = issueSessionToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('stores a hash that is not the token and that the token reproduces', () => {
    const { token, tokenHash } = issueSessionToken();

    expect(tokenHash).not.toBe(token);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).toBe(tokenHash);
  });
});
