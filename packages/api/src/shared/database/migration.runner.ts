import * as path from 'path';
import { promises as fs } from 'fs';
import { Kysely } from 'kysely';
import { Migrator, FileMigrationProvider } from 'kysely/migration';
import { PikSlotsDatabase } from './schema';
import { Logger } from '@nestjs/common';

/**
 * Runs all pending Kysely migrations against the provided `db` instance.
 *
 * Called automatically at application startup from `PikslotsDatabaseModule`
 * so the schema is always up to date before the first request is served.
 * Uses the same connection pool as the rest of the app — no second pool is
 * created.
 *
 * Throws if any migration fails, which will abort the NestJS bootstrap and
 * prevent the app from starting with a stale schema.
 *
 * Several API instances may start at once, and each runs this. That is safe
 * only because of Kysely's lock: on Postgres the Migrator runs every pending
 * migration in one transaction holding `pg_advisory_xact_lock`, so the other
 * instances wait, then find nothing left to run. A migration that can't run
 * in a transaction (e.g. `CREATE INDEX CONCURRENTLY`) would break this.
 * Covered by test/database/concurrent-migrations.e2e-test.ts.
 */
export async function runMigrations(db: Kysely<PikSlotsDatabase>) {
  const logger = new Logger('Migrations');
  logger.log('Running pending migrations');
  const migrator = new Migrator({
    db,
    provider: new FileMigrationProvider({
      fs,
      path,
      migrationFolder: path.join(__dirname, './migrations'),
    }),
  });

  const { error, results } = await migrator.migrateToLatest();

  results?.forEach((result) => {
    if (result.status === 'Success') {
      logger.log(`Migration applied: ${result.migrationName}`);
    } else if (result.status === 'Error') {
      logger.error(`Migration failed: ${result.migrationName}`);
    }
  });

  if (error) {
    logger.error(
      'Migrations failed and were rolled back; the API stops until they succeed',
    );
    throw error instanceof Error
      ? error
      : new Error('Migration failed', { cause: error });
  }

  const applied = results?.filter((r) => r.status === 'Success').length ?? 0;
  logger.log(
    applied
      ? `Migrations done: ${applied} applied`
      : 'Migrations done: the schema is up to date',
  );
}
