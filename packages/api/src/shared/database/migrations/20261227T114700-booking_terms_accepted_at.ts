import { type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Records when a customer accepted the business's terms and conditions while
 * booking from the public booking page. Stays NULL when terms acceptance was
 * not required or the booking was created by staff.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .addColumn('terms_accepted_at', 'timestamptz')
    .execute();

  await db.schema
    .alterTable('class_session_guests')
    .addColumn('terms_accepted_at', 'timestamptz')
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('class_session_guests')
    .dropColumn('terms_accepted_at')
    .execute();

  await db.schema
    .alterTable('bookings')
    .dropColumn('terms_accepted_at')
    .execute();
}
