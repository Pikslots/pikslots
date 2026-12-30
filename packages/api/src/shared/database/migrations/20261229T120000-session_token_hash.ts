import { type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * The `jid` cookie used to hold the session id, which the session list also
 * returned. It now holds a random token and the row keeps only its SHA-256.
 * Existing rows have no token and their ids must stop working as cookies, so
 * they are removed: everyone signs in once more after this migration.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.deleteFrom('sessions').execute();

  await db.schema
    .alterTable('sessions')
    .addColumn('token_hash', 'varchar', (col) => col.notNull().unique())
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.deleteFrom('sessions').execute();

  await db.schema.alterTable('sessions').dropColumn('token_hash').execute();
}
