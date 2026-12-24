import { Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Online payments (issue #194), part 2 of 3: how a business takes online
 * payments. One row per business, created the first time it saves them; a
 * business without a row has online payments off.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  // ── payment_settings ───────────────────────────────────────────────────────
  await db.schema
    .createTable('payment_settings')
    .addColumn('business_id', 'uuid', (col) =>
      col
        .primaryKey()
        .notNull()
        .references('businesses.id')
        .onDelete('cascade'),
    )
    .addColumn('online_payments_enabled', 'boolean', (col) =>
      col.notNull().defaultTo(false),
    )
    .addColumn(
      'payment_requirement',
      sql`varchar CHECK (payment_requirement IN ('none', 'optional', 'required'))`,
      (col) => col.notNull(),
    )
    .addColumn(
      'payment_amount',
      sql`varchar CHECK (payment_amount IN ('full', 'deposit'))`,
      (col) => col.notNull(),
    )
    .addColumn(
      'deposit_type',
      sql`varchar CHECK (deposit_type IN ('fixed', 'percent'))`,
      (col) => col.notNull(),
    )
    .addColumn('deposit_value', 'varchar(20)', (col) => col.notNull())
    .addColumn(
      'capture_mode',
      sql`varchar CHECK (capture_mode IN ('immediate', 'on_completion'))`,
      (col) => col.notNull(),
    )
    .addColumn('pending_payment_timeout_mins', 'smallint', (col) =>
      col.notNull(),
    )
    .addColumn('receipts_enabled', 'boolean', (col) =>
      col.notNull().defaultTo(false),
    )
    .addColumn('vat_code', 'smallint', (col) => col.notNull().defaultTo(1))
    .addColumn('tax_system_code', 'smallint')
    .addColumn('payment_subject', 'varchar', (col) =>
      col.notNull().defaultTo('service'),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_by', 'varchar', (col) => col.notNull())
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropTable('payment_settings').execute();
}
