import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/** Redis database the e2e suite runs in, kept apart from dev's database 0. */
const E2E_REDIS_DB = '1';

/** Never used outside the e2e suite. */
const E2E_ENCRYPTION_KEY =
  '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';

/**
 * Force-loads .test.env over whatever is already in process.env. Runs as a
 * Jest setupFile (see jest-e2e.json) before any test module is imported, and
 * from global-setup/global-teardown before they wipe the test infra.
 *
 * Needed because runners like Nx auto-load the monorepo root .env into the
 * task's environment before jest even starts, and @nestjs/config never
 * overwrites a key that's already set — so without this, running the suite
 * via `nx run @pikslots/api:test-e2e` silently hits dev's database.
 *
 * In CI there's no .test.env file; the workflow sets real env vars instead,
 * so the file load is a no-op there.
 *
 * REDIS_DB is pinned here rather than left to .test.env (which is gitignored,
 * so every machine has its own copy): the suite wipes its Redis database
 * before and after a run, and local dev shares the same Redis server.
 */
export function loadTestEnv(): void {
  const testEnvPath = join(__dirname, '../../../../.test.env');

  if (existsSync(testEnvPath)) {
    Object.assign(process.env, parseEnv(readFileSync(testEnvPath, 'utf8')));
  }

  process.env.REDIS_DB = E2E_REDIS_DB;

  // Suites call the public routes far more often than a real caller would.
  // The rate limit test switches limits on for itself.
  process.env.RATE_LIMIT_ENABLED = 'false';

  // A test-only encryption key (stored payment credentials), also when the root
  // .env leaves ENCRYPTION_KEY blank; and the e2e client on localhost counts as
  // YooKassa when it calls the webhook.
  process.env.ENCRYPTION_KEY ||= E2E_ENCRYPTION_KEY;
  process.env.YOOKASSA_WEBHOOK_IP_ALLOWLIST = '127.0.0.1,::1';
}

loadTestEnv();
