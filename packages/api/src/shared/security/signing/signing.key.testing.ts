import type { ConfigService } from '@nestjs/config';
import type { Env } from 'src/shared/config/env';
import { SigningKeyService } from './signing.key.service';

export const TEST_SIGNING_SECRET = 'test-token-signing-secret-0123456789abcdef';

/** A SigningKeyService over the given variables, for unit tests. */
export function testSigningKeys(
  env: Partial<Record<keyof Env, string>> = {},
): SigningKeyService {
  const values: Partial<Record<keyof Env, string>> = {
    TOKEN_SIGNING_SECRET: TEST_SIGNING_SECRET,
    ...env,
  };
  const config = {
    get: (key: keyof Env) => values[key],
  } as unknown as ConfigService<Env, true>;
  return new SigningKeyService(config);
}
