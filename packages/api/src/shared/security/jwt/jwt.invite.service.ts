import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  UnauthenticatedError,
  ValidationError,
  Result,
} from '@pikslots/domain';
import * as jwt from 'jsonwebtoken';
import { Env } from 'src/shared/config/env';
import { SigningKeyService } from '../signing/signing.key.service';

const INVITE_PURPOSE = 'invite'; // no other token carries it, so review and manage-booking tokens are refused here

const invalidInviteLink = (): ValidationError => ({
  kind: 'validation',
  message: 'Invite link is invalid or has been tampered with',
  timestamp: new Date(),
});

@Injectable()
export class JwtInviteService {
  constructor(
    private readonly configService: ConfigService<Env, true>,
    private readonly signingKeys: SigningKeyService,
  ) {}

  private get secret(): string | Buffer {
    return this.signingKeys.keyFor(INVITE_PURPOSE);
  }

  signInviteToken<T extends object>(payload: T): string {
    return jwt.sign({ ...payload, purpose: INVITE_PURPOSE }, this.secret, {
      expiresIn: this.configService.getOrThrow('INVITE_JWT_EXPIRES_IN', {
        infer: true,
      }),
      algorithm: 'HS256',
    });
  }

  verifyInviteToken<T extends object>(
    token: string,
  ): Result<T, UnauthenticatedError | ValidationError> {
    let decoded: string | jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch (error) {
      return { ok: false, error: this.mapJwtError(error) };
    }

    if (typeof decoded !== 'object' || !this.hasInvitePurpose(decoded))
      return { ok: false, error: invalidInviteLink() };

    const { purpose, ...payload } = decoded;
    return { ok: true, value: payload as T };
  }

  // Invites sent before `purpose` was added have none. They are signed with
  // INVITE_JWT_SECRET, so they are accepted only while that is still set.
  private hasInvitePurpose(decoded: jwt.JwtPayload): boolean {
    if (decoded.purpose === undefined)
      return this.signingKeys.isLegacy(INVITE_PURPOSE);
    return decoded.purpose === INVITE_PURPOSE;
  }

  /** Whether an invite link sent at `invitedAt` has passed its expiry. */
  isInviteExpired(invitedAt: Date): boolean {
    return invitedAt.getTime() + this.inviteLifetimeMs() <= Date.now();
  }

  // INVITE_JWT_EXPIRES_IN is a duration string ('7d', '5m'); let jsonwebtoken parse it
  // so the lifetime always matches the `exp` it puts in real invite tokens.
  private inviteLifetimeMs(): number {
    const { iat, exp } = jwt.decode(this.signInviteToken({})) as jwt.JwtPayload;
    return ((exp ?? 0) - (iat ?? 0)) * 1000;
  }

  private mapJwtError(error: unknown): UnauthenticatedError | ValidationError {
    if (error instanceof jwt.TokenExpiredError) {
      return {
        kind: 'unauthenticated',
        message: 'Invite link has expired',
        timestamp: new Date(),
      } satisfies UnauthenticatedError;
    }

    if (error instanceof jwt.JsonWebTokenError) return invalidInviteLink();

    return {
      kind: 'unauthenticated',
      message: 'Invite link is not accepted',
      timestamp: new Date(),
    } satisfies UnauthenticatedError;
  }
}
