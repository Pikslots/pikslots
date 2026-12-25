import * as jwt from 'jsonwebtoken';
import { deriveSigningKey } from 'src/shared/security/signing/signing.key';
import {
  TEST_SIGNING_SECRET,
  testSigningKeys,
} from 'src/shared/security/signing/signing.key.testing';
import { CustomerManageBookingTokenService } from './customer.manage.booking.token.service';

const SECRET = deriveSigningKey(TEST_SIGNING_SECRET, 'manage_booking');

function service(
  secret = TEST_SIGNING_SECRET,
): CustomerManageBookingTokenService {
  return new CustomerManageBookingTokenService(
    testSigningKeys({ TOKEN_SIGNING_SECRET: secret }),
  );
}

describe('CustomerManageBookingTokenService', () => {
  const payload = {
    bookingId: 'booking-1',
    businessId: 'business-1',
    bookingStartTime: '2030-06-16T15:00:00.000Z',
  };
  const withEnd = { ...payload, bookingEndTime: '2030-06-16T15:45:00.000Z' };

  it('reads back what it signed', () => {
    const tokens = service();
    expect(tokens.verify(tokens.sign(withEnd))).toEqual({
      ok: true,
      value: payload,
    });
  });

  it('stores the start as a full ISO instant', () => {
    const tokens = service();
    const result = tokens.verify(
      tokens.sign({ ...withEnd, bookingStartTime: '2030-06-16T15:00:00Z' }),
    );
    expect(result.ok && result.value.bookingStartTime).toBe(
      '2030-06-16T15:00:00.000Z',
    );
  });

  it('keeps working a day after the booking ends', () => {
    const tokens = service();
    const token = tokens.sign(withEnd, new Date('2030-06-16T15:00:00.000Z'));
    const decoded = jwt.decode(token) as jwt.JwtPayload;
    expect(decoded.exp).toBe(Date.parse('2030-06-17T15:45:00.000Z') / 1000);
  });

  it('rejects an expired link as expired', () => {
    const expired = jwt.sign(
      { ...payload, purpose: 'manage_booking' },
      SECRET,
      { expiresIn: -10 },
    );
    const result = service().verify(expired);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('expired');
  });

  it('rejects a token signed with another secret', () => {
    const result = service().verify(
      service('another-signing-secret-0123456789abcdef').sign(withEnd),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('invalid');
  });

  it('rejects a token made for another purpose', () => {
    const review = jwt.sign({ ...payload, purpose: 'review' }, SECRET);
    const result = service().verify(review);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe('invalid');
  });
});
