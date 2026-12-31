import { sql, type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * A booking's free-text `label` becomes `status`, one of a fixed set, so that
 * conflict checks, emails and the customer's booking link can act on it: a
 * cancelled or no-show booking no longer holds its time.
 *
 * The status is read from the label with only its letters in lower case, so
 * "No Show", "no-show" and "no_show" all become `no_show`. A label of the
 * business's own, or none, becomes `pending`: like before, such a booking
 * gets no reminders.
 *
 * `label` is kept, unread, so this can be undone; a later migration drops it.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('bookings')
    .addColumn('status', 'varchar(20)', (col) =>
      col.notNull().defaultTo('pending'),
    )
    .execute();

  await sql`
    update bookings
    set status = case regexp_replace(lower(coalesce(label, '')), '[^a-z]', '', 'g')
      when 'confirmed' then 'confirmed'
      when 'completed' then 'completed'
      when 'cancelled' then 'cancelled'
      when 'canceled' then 'cancelled'
      when 'noshow' then 'no_show'
      else 'pending'
    end
  `.execute(db);

  await sql`
    alter table bookings
    add constraint bookings_status_check
    check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'no_show'))
  `.execute(db);
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.alterTable('bookings').dropColumn('status').execute();
}
