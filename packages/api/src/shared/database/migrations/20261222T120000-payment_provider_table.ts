import { Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Online payments (issue #194), part 1 of 3: each business's payment
 * provider, i.e. its own connected YooKassa shop. What differs per provider is
 * in `details`: its config, and its secrets as one encrypted string.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  // ── payment_providers ──────────────────────────────────────────────────────
  await db.schema
    .createTable('payment_providers')
    .addColumn('id', 'uuid', (col) => col.primaryKey().notNull())
    .addColumn('business_id', 'uuid', (col) =>
      col.notNull().references('businesses.id').onDelete('cascade'),
    )
    .addColumn('name', sql`varchar CHECK (name IN ('yookassa'))`, (col) =>
      col.notNull(),
    )
    .addColumn(
      'mode',
      sql`varchar CHECK (mode IN ('api_key', 'oauth'))`,
      (col) => col.notNull(),
    )
    .addColumn(
      'status',
      sql`varchar CHECK (status IN ('connected', 'disconnected', 'expired', 'error'))`,
      (col) => col.notNull(),
    )
    // the account at the provider, e.g. YooKassa's shopId
    .addColumn('account_id', 'varchar(64)', (col) => col.notNull())
    .addColumn('secret_hint', 'varchar(4)')
    .addColumn('credentials_expire_at', 'timestamptz')
    // what differs per provider: { v, config, secrets }. `secrets` is the
    // provider's credentials as one AES-256-GCM string, null once disconnected.
    .addColumn('details', 'jsonb', (col) => col.notNull())
    .addColumn('last_webhook_at', 'timestamptz')
    .addColumn('test_mode', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('expiry_notices_sent', 'jsonb', (col) =>
      col.notNull().defaultTo(sql`'[]'::jsonb`),
    )
    .addColumn('last_error', 'text')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('created_by', 'varchar', (col) => col.notNull())
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_by', 'varchar', (col) => col.notNull())
    .addColumn('deleted_at', 'timestamptz')
    .addColumn('deleted_by', 'varchar')
    .addColumn('is_deleted', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();

  // one live provider per business; disconnected ones stay for old transactions
  await sql`CREATE UNIQUE INDEX idx_payment_provider_business_live
    ON payment_providers (business_id) WHERE is_deleted = false`.execute(db);

  // the daily token expiry check
  await sql`CREATE INDEX idx_payment_provider_credentials_expiry
    ON payment_providers (credentials_expire_at, id)
    WHERE is_deleted = false AND mode = 'oauth'`.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropTable('payment_providers').execute();
}
