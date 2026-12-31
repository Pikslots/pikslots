import type { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import type { Env } from '../../config/env';
import { deriveSigningKey } from '../signing/signing.key';
import type { SigningKeyService } from '../signing/signing.key.service';
import {
  TEST_SIGNING_SECRET,
  testSigningKeys,
} from '../signing/signing.key.testing';
import { JwtInviteService, describeDuration } from './jwt.invite.service';

const OLD_SECRET = 'old-invite-secret';

function service(
  keys: SigningKeyService = testSigningKeys(),
  expiresIn = '7d',
) {
  const config = {
    getOrThrow: () => expiresIn,
  } as unknown as ConfigService<Env, true>;
  return new JwtInviteService(config, keys);
}

describe('JwtInviteService', () => {
  const payload = { userId: 'user-1', businessId: 'business-1' };

  it('reads back what it signed, without the purpose claim', () => {
    const invites = service();
    const result = invites.verifyInviteToken(invites.signInviteToken(payload));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject(payload);
    expect(result.value).not.toHaveProperty('purpose');
  });

  it('signs with the key derived for invites', () => {
    const token = service().signInviteToken(payload);
    const decoded = jwt.verify(
      token,
      deriveSigningKey(TEST_SIGNING_SECRET, 'invite'),
    ) as jwt.JwtPayload;
    expect(decoded.purpose).toBe('invite');
  });

  it('rejects a token without a purpose once the old secret is gone', () => {
    const old = jwt.sign(
      payload,
      deriveSigningKey(TEST_SIGNING_SECRET, 'invite'),
    );
    const result = service().verifyInviteToken(old);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('validation');
  });

  it('accepts an invite sent before the upgrade while INVITE_JWT_SECRET is set', () => {
    const old = jwt.sign(payload, OLD_SECRET, { expiresIn: '7d' });
    const invites = service(testSigningKeys({ INVITE_JWT_SECRET: OLD_SECRET }));
    const result = invites.verifyInviteToken(old);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toMatchObject(payload);
  });

  it('rejects another purpose even while INVITE_JWT_SECRET is set', () => {
    const review = jwt.sign({ ...payload, purpose: 'review' }, OLD_SECRET);
    const invites = service(testSigningKeys({ INVITE_JWT_SECRET: OLD_SECRET }));
    expect(invites.verifyInviteToken(review).ok).toBe(false);
  });

  it('rejects a link signed with another secret', () => {
    const other = service(
      testSigningKeys({
        TOKEN_SIGNING_SECRET: 'another-signing-secret-0123456789abcdef',
      }),
    );
    const result = service().verifyInviteToken(other.signInviteToken(payload));
    expect(result.ok).toBe(false);
  });

  it('reports an expired link as unauthorized', () => {
    const expired = jwt.sign(
      { ...payload, purpose: 'invite' },
      deriveSigningKey(TEST_SIGNING_SECRET, 'invite'),
      { expiresIn: -10 },
    );
    const result = service().verifyInviteToken(expired);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error.message).toBe('Invite link has expired');
  });
});

describe('inviteLifetimeText', () => {
  it.each([
    ['7d', '7 days'],
    ['48h', '2 days'],
    ['36h', '36 hours'],
    ['1h', '1 hour'],
    ['5m', '5 minutes'],
  ])('writes INVITE_JWT_EXPIRES_IN=%s as %s', (expiresIn, text) => {
    expect(service(testSigningKeys(), expiresIn).inviteLifetimeText()).toBe(
      text,
    );
  });
});

describe('describeDuration', () => {
  it('rounds part of a minute up to a whole one', () => {
    expect(describeDuration(30_000)).toBe('1 minute');
    expect(describeDuration(90_000)).toBe('2 minutes');
  });
});
