import { Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Online payments (issue #194), part 3 of 3: the payment transactions taken on
 * the booking page and their refunds, and the payment status shown on bookings
 * and class seats. Amounts are numeric(15,2), which `pg` reads back as the
 * decimal strings the domain uses.
 *
 * Transactions keep the booking's id and reference without a foreign key, so
 * they stay readable after a booking is deleted.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  // ── payment_transactions ───────────────────────────────────────────────────
  await db.schema
    .createTable('payment_transactions')
    .addColumn('id', 'uuid', (col) => col.primaryKey().notNull())
    .addColumn('business_id', 'uuid', (col) =>
      col.notNull().references('businesses.id').onDelete('cascade'),
    )
    .addColumn('provider_id', 'uuid', (col) =>
      col.notNull().references('payment_providers.id'),
    )
    .addColumn(
      'target_kind',
      sql`varchar CHECK (target_kind IN ('booking', 'class_seat'))`,
      (col) => col.notNull(),
    )
    .addColumn('booking_id', 'uuid') // target_kind = booking
    .addColumn('class_session_id', 'uuid') // target_kind = class_seat
    .addColumn('customer_id', 'uuid') // target_kind = class_seat
    .addColumn('booking_ref', 'varchar(50)', (col) => col.notNull())
    // { firstName, lastName, email, phone } as typed on the booking page
    .addColumn('contact', 'jsonb', (col) => col.notNull())
    .addColumn('provider_name', 'varchar', (col) => col.notNull())
    .addColumn('provider_payment_id', 'varchar(64)', (col) => col.unique())
    .addColumn('idempotence_key', 'varchar(64)', (col) => col.notNull())
    .addColumn('amount', sql`numeric(15, 2)`, (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull())
    .addColumn(
      'kind',
      sql`varchar CHECK (kind IN ('full', 'deposit'))`,
      (col) => col.notNull(),
    )
    .addColumn('capture', 'boolean', (col) => col.notNull())
    .addColumn('holds_slot', 'boolean', (col) => col.notNull())
    .addColumn(
      'status',
      sql`varchar CHECK (status IN ('pending', 'waiting_for_capture', 'succeeded', 'canceled'))`,
      (col) => col.notNull(),
    )
    .addColumn('cancellation_reason', 'varchar')
    .addColumn('payment_method', 'varchar')
    .addColumn('payment_method_title', 'varchar')
    .addColumn('commission', sql`numeric(15, 2)`)
    .addColumn('test_mode', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('hold_expires_at', 'timestamptz', (col) => col.notNull())
    .addColumn('capture_expires_at', 'timestamptz')
    .addColumn('paid_at', 'timestamptz')
    .addColumn('refunded_amount', sql`numeric(15, 2)`, (col) =>
      col.notNull().defaultTo('0'),
    )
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
    .addCheckConstraint(
      'payment_transactions_target_check',
      sql`(target_kind = 'booking' AND booking_id IS NOT NULL)
        OR (target_kind = 'class_seat' AND class_session_id IS NOT NULL AND customer_id IS NOT NULL)`,
    )
    .execute();

  // Transactions, newest first, with and without a status filter
  await sql`CREATE INDEX idx_payment_transaction_business_created
    ON payment_transactions (business_id, created_at DESC, id DESC)`.execute(
    db,
  );
  await sql`CREATE INDEX idx_payment_transaction_business_status_created
    ON payment_transactions (business_id, status, created_at DESC, id DESC)`.execute(
    db,
  );

  // a booking's or a seat's newest transaction
  await sql`CREATE INDEX idx_payment_transaction_booking
    ON payment_transactions (booking_id, created_at DESC)
    WHERE booking_id IS NOT NULL`.execute(db);
  await sql`CREATE INDEX idx_payment_transaction_class_seat
    ON payment_transactions (class_session_id, customer_id, created_at DESC)
    WHERE class_session_id IS NOT NULL`.execute(db);

  // reconciliation: pending transactions past their hold
  await sql`CREATE INDEX idx_payment_transaction_pending_hold
    ON payment_transactions (hold_expires_at, id) WHERE status = 'pending'`.execute(
    db,
  );

  // ── payment_refunds ────────────────────────────────────────────────────────
  await db.schema
    .createTable('payment_refunds')
    .addColumn('id', 'uuid', (col) => col.primaryKey().notNull())
    .addColumn('transaction_id', 'uuid', (col) =>
      col.notNull().references('payment_transactions.id').onDelete('cascade'),
    )
    .addColumn('business_id', 'uuid', (col) =>
      col.notNull().references('businesses.id').onDelete('cascade'),
    )
    .addColumn('provider_refund_id', 'varchar(64)', (col) => col.unique())
    .addColumn('idempotence_key', 'varchar(64)', (col) => col.notNull())
    .addColumn('amount', sql`numeric(15, 2)`, (col) => col.notNull())
    .addColumn('currency', 'varchar(3)', (col) => col.notNull())
    .addColumn(
      'status',
      sql`varchar CHECK (status IN ('pending', 'succeeded', 'canceled'))`,
      (col) => col.notNull(),
    )
    .addColumn('reason', 'varchar(250)', (col) => col.notNull().defaultTo(''))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('created_by', 'varchar', (col) => col.notNull())
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_by', 'varchar', (col) => col.notNull())
    .execute();

  await sql`CREATE INDEX idx_payment_refund_transaction
    ON payment_refunds (transaction_id, created_at)`.execute(db);

  // ── payment status on bookings and class seats ─────────────────────────────
  const paymentStatus = sql`varchar CHECK (payment_status IN
    ('pending', 'authorized', 'paid', 'partially_refunded', 'refunded', 'failed'))`;

  await db.schema
    .alterTable('bookings')
    .addColumn('payment_status', paymentStatus)
    .execute();
  await db.schema
    .alterTable('class_session_guests')
    .addColumn('payment_status', paymentStatus)
    .execute();

  // the bookings list's payment status filter
  await sql`CREATE INDEX idx_booking_business_payment_status
    ON bookings (business_id, payment_status)
    WHERE payment_status IS NOT NULL`.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_booking_business_payment_status`.execute(
    db,
  );
  await db.schema
    .alterTable('class_session_guests')
    .dropColumn('payment_status')
    .execute();
  await db.schema.alterTable('bookings').dropColumn('payment_status').execute();
  await db.schema.dropTable('payment_refunds').execute();
  await db.schema.dropTable('payment_transactions').execute();
}
