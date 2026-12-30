import { type Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Lets every API instance run the reminder task without sending a reminder
 * twice. `reminded_for` holds the start time the booking's reminder was sent
 * for; NULL until then. The task claims a booking by setting it in the same
 * UPDATE that picks the booking, so only one instance gets each row. A booking
 * moved to another time no longer matches, and is reminded again.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .addColumn('reminded_for', 'timestamptz')
    .execute();

  // The task looks up a one-minute slice of start times, every minute
  await sql`CREATE INDEX idx_booking_start_time
    ON bookings (booking_start_time)
    WHERE is_deleted = false`.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropIndex('idx_booking_start_time').execute();

  await db.schema.alterTable('bookings').dropColumn('reminded_for').execute();
}
