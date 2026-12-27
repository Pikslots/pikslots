import { Kysely, PostgresDialect, sql } from 'kysely';
import { Client, Pool } from 'pg';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { PikSlotsDatabase } from '../../src/shared/database/schema';
import { runMigrations } from '../../src/shared/database/migration.runner';

/**
 * Two API instances starting at once against an empty database: both must
 * come up, and each migration must run once. Uses a database of its own,
 * next to the suite's, so the other suites' schema is never touched.
 */
describe('runMigrations: two instances at once', () => {
  jest.setTimeout(120000);

  const suiteUrl = new URL(process.env.DATABASE_URL ?? '');
  const databaseName = `${suiteUrl.pathname.slice(1)}_migrations`;
  const databaseUrl = new URL(suiteUrl);
  databaseUrl.pathname = `/${databaseName}`;

  const instances: Kysely<PikSlotsDatabase>[] = [];

  async function onServer(query: string): Promise<void> {
    const client = new Client({ connectionString: suiteUrl.toString() });
    await client.connect();
    try {
      await client.query(query);
    } finally {
      await client.end();
    }
  }

  function startInstance(): Kysely<PikSlotsDatabase> {
    const db = new Kysely<PikSlotsDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool({ connectionString: databaseUrl.toString(), max: 10 }),
      }),
    });
    instances.push(db);
    return db;
  }

  beforeAll(async () => {
    if (!databaseName.endsWith('_test_migrations'))
      throw new Error(
        `[e2e] Refusing to recreate database '${databaseName}': the suite's database name must end with '_test'.`,
      );
    await onServer(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await onServer(`CREATE DATABASE "${databaseName}"`);
  });

  afterAll(async () => {
    await Promise.all(instances.map((db) => db.destroy()));
    await onServer(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
  });

  it('both start, and every migration runs once', async () => {
    const [first, second] = [startInstance(), startInstance()];

    // A migration run twice fails on its own CREATE TABLE, which rejects here.
    await expect(
      Promise.all([runMigrations(first), runMigrations(second)]),
    ).resolves.toBeDefined();

    const migrationFiles = readdirSync(
      join(__dirname, '../../src/shared/database/migrations'),
    ).filter((file) => /\.(ts|js)$/.test(file));

    const { rows } = await sql<{ name: string }>`
      select name from kysely_migration
    `.execute(first);

    expect(rows).toHaveLength(migrationFiles.length);
  });
});
