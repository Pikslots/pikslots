import { type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * A booking now gets up to three reminders, each at its own time: one to the
 * customer, one to the assigned team member at the time the business set, and
 * one in the app at the time the team member chose. `reminded_for` keeps
 * tracking the last; these two track the others the same way, holding the
 * start time the reminder was sent for, NULL until then.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .addColumn('customer_reminded_for', 'timestamptz')
    .addColumn('team_reminded_for', 'timestamptz')
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .dropColumn('customer_reminded_for')
    .dropColumn('team_reminded_for')
    .execute();
}
