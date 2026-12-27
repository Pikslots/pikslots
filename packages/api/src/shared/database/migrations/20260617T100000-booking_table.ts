import { type Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .createTable('bookings')
    .addColumn('id', 'uuid', (col) => col.primaryKey().notNull())
    .addColumn('booking_id', 'varchar(50)', (col) => col.notNull())
    .addColumn('booking_start_time', 'timestamptz', (col) => col.notNull())
    .addColumn('booking_end_time', 'timestamptz', (col) => col.notNull())
    .addColumn('business_id', 'uuid', (col) =>
      col.notNull().references('businesses.id').onDelete('cascade'),
    )
    .addColumn('service_id', 'uuid', (col) =>
      col.references('services.id').onDelete('restrict'),
    )
    .addColumn('service_snapshot', 'jsonb', (col) => col.notNull())
    .addColumn('customer_id', 'uuid', (col) =>
      col.notNull().references('customers.id').onDelete('restrict'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.references('users.id').onDelete('restrict'),
    )
    // The customer's answers to the business's custom fields from the public
    // booking page, as [{ label, type, value }] with a copy of each field.
    // Empty for bookings made by staff.
    .addColumn('custom_field_answers', 'jsonb', (col) =>
      col.notNull().defaultTo(sql`'[]'::jsonb`),
    )
    // When the customer was emailed a review link. Senders set it with
    // `WHERE review_requested_at IS NULL` before emailing, so a booking is
    // asked once even when two senders run at the same time.
    .addColumn('review_requested_at', 'timestamptz')
    // audit
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('created_by', 'uuid', (col) => col.notNull())
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_by', 'uuid', (col) => col.notNull())
    .addColumn('deleted_at', 'timestamptz', (col) => col.defaultTo(null))
    .addColumn('deleted_by', 'uuid', (col) => col.defaultTo(null))
    .addColumn('is_deleted', 'boolean', (col) => col.notNull().defaultTo(false))
    .execute();

  // human-readable booking_id unique per business
  await db.schema
    .createIndex('idx_booking_business_id_booking_id')
    .on('bookings')
    .columns(['business_id', 'booking_id'])
    .unique()
    .execute();

  // prevent double-booking: no two active bookings on the same business can overlap
  // enforced via partial index — overlapping time range constraint handled in app layer via hasConflict()
  await db.schema
    .createIndex('idx_booking_business_time_active')
    .on('bookings')
    .columns(['business_id', 'booking_start_time', 'booking_end_time'])
    .where(sql.ref('is_deleted'), '=', false)
    .execute();

  await db.schema
    .createIndex('idx_booking_business_id')
    .on('bookings')
    .column('business_id')
    .execute();

  await db.schema
    .createIndex('idx_booking_service_id')
    .on('bookings')
    .column('service_id')
    .execute();

  await db.schema
    .createIndex('idx_booking_customer_id')
    .on('bookings')
    .column('customer_id')
    .execute();

  await db.schema
    .createIndex('idx_booking_is_deleted')
    .on('bookings')
    .column('is_deleted')
    .execute();

  await db.schema
    .createIndex('idx_booking_user_id')
    .on('bookings')
    .column('user_id')
    .execute();

  // Bookings still waiting for a review request, by when they ended
  await sql`CREATE INDEX idx_booking_review_request_pending
    ON bookings (booking_end_time, id)
    WHERE review_requested_at IS NULL AND is_deleted = false`.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropTable('bookings').execute();
}
