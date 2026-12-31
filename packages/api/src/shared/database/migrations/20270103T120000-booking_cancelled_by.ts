import { sql, type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Records who cancelled a booking and when, so the dashboard can show it:
 * the customer from their booking link, or a team member from the dashboard.
 * `updated_by` can't say, since the next edit overwrites it.
 *
 * The columns are nullable with no default, so adding them doesn't rewrite
 * the table. Bookings cancelled before this stay null: nothing kept says who
 * cancelled them.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .addColumn('cancelled_at', 'timestamptz')
    .addColumn('cancelled_by', 'varchar(20)')
    .addColumn('cancelled_by_user_id', 'uuid')
    .execute();

  await sql`
    alter table bookings
    add constraint bookings_cancelled_by_check
    check (cancelled_by in ('customer', 'team'))
  `.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .dropColumn('cancelled_at')
    .dropColumn('cancelled_by')
    .dropColumn('cancelled_by_user_id')
    .execute();
}
