import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from 'src/shared/config/env';
import {
  deriveSigningKey,
  parseSigningSecret,
  SIGNING_PURPOSES,
  type SigningPurpose,
} from './signing.key';

/**
 * The per-purpose secrets used before TOKEN_SIGNING_SECRET. While one is set
 * it is still used for its purpose, so links already sent keep working after
 * the upgrade. To be removed in a later release.
 */
const LEGACY_SECRETS = {
  invite: 'INVITE_JWT_SECRET',
  review: 'REVIEW_TOKEN_SECRET',
  manage_booking: 'MANAGE_BOOKING_TOKEN_SECRET',
} as const satisfies Record<SigningPurpose, keyof Env>;

interface SigningKey {
  key: string | Buffer;
  legacy: boolean;
}

/**
 * The key every token service signs and verifies with. All of them come from
 * TOKEN_SIGNING_SECRET, one derived per purpose, so there is one secret to
 * set and rotate. Provided globally by PikslotsSecurityModule.
 */
@Injectable()
export class SigningKeyService {
  private readonly keys: Record<SigningPurpose, SigningKey>;

  constructor(config: ConfigService<Env, true>) {
    const secret = parseSigningSecret(
      config.get('TOKEN_SIGNING_SECRET', { infer: true }),
    );
    this.keys = Object.fromEntries(
      SIGNING_PURPOSES.map((purpose) => {
        const legacy = config.get(LEGACY_SECRETS[purpose], { infer: true });
        const key: SigningKey = legacy
          ? { key: legacy, legacy: true }
          : { key: deriveSigningKey(secret, purpose), legacy: false };
        return [purpose, key];
      }),
    ) as Record<SigningPurpose, SigningKey>;
  }

  keyFor(purpose: SigningPurpose): string | Buffer {
    return this.keys[purpose].key;
  }

  /** Whether the purpose still uses its old secret, whose tokens may have no `purpose` claim. */
  isLegacy(purpose: SigningPurpose): boolean {
    return this.keys[purpose].legacy;
  }
}
