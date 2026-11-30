import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Jest setupFile (see jest-e2e.json) — runs before any test module is
 * imported. Force-loads .test.env over whatever is already in process.env.
 *
 * Needed because runners like Nx auto-load the monorepo root .env into the
 * task's environment before jest even starts, and @nestjs/config never
 * overwrites a key that's already set — so without this, running the suite
 * via `nx run @pikslots/api:test-e2e` silently hits dev's database.
 *
 * In CI there's no .test.env file; the workflow sets real env vars instead,
 * so this is a no-op there.
 */
const testEnvPath = join(__dirname, '../../../../.test.env');

if (existsSync(testEnvPath)) {
  Object.assign(process.env, parseEnv(readFileSync(testEnvPath, 'utf8')));
}
