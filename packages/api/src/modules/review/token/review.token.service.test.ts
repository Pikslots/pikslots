import * as jwt from 'jsonwebtoken';
import { deriveSigningKey } from '../../../shared/security/signing/signing.key';
import {
  TEST_SIGNING_SECRET,
  testSigningKeys,
} from '../../../shared/security/signing/signing.key.testing';
import { ReviewTokenService } from './review.token.service';

const SECRET = deriveSigningKey(TEST_SIGNING_SECRET, 'review');

function service(secret = TEST_SIGNING_SECRET): ReviewTokenService {
  return new ReviewTokenService(
    testSigningKeys({ TOKEN_SIGNING_SECRET: secret }),
  );
}

describe('ReviewTokenService', () => {
  const payload = { bookingId: 'booking-1', businessId: 'business-1' };

  it('reads back what it signed', () => {
    const tokens = service();
    const result = tokens.verify(tokens.sign(payload));
    expect(result).toEqual({ ok: true, value: payload });
  });

  it('rejects an expired link as expired', () => {
    const expired = jwt.sign({ ...payload, purpose: 'review' }, SECRET, {
      expiresIn: -10,
    });
    const result = service().verify(expired);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('expired');
  });

  it('rejects a link signed with another secret', () => {
    const result = service().verify(
      service('another-signing-secret-0123456789abcdef').sign(payload),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('invalid');
  });

  it('rejects a token made for something else, even with the same secret', () => {
    const login = jwt.sign({ userId: 'user-1', ...payload }, SECRET);
    const result = service().verify(login);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('invalid');
  });

  it('rejects text that is not a token', () => {
    const result = service().verify('not-a-token');
    expect(result.ok).toBe(false);
  });
});
