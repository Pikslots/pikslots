import { sql, type Kysely, type Transaction } from 'kysely';
import {
  CANCELLED_CLASS_SESSION_LABEL,
  SLOT_FREEING_BOOKING_STATUSES,
} from '@pikslots/domain';
import type { PikSlotsDatabase } from './schema';

/**
 * Makes everything that writes to one team member's calendar take turns.
 * Checking that a time is free and then saving are two statements, so two
 * requests arriving together could both find the time free and both save.
 * Whoever saves a booking or a class session for the team member takes this
 * lock first, inside the transaction that checks and writes; the next one
 * waits, and then sees what the first saved. Postgres releases it when the
 * transaction ends.
 */
export async function lockProviderSchedule(
  trx: Transaction<PikSlotsDatabase>,
  userId: string,
): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtextextended(${`provider-schedule:${userId}`}, 0))`.execute(
    trx,
  );
}

export interface ProviderBusyQuery {
  businessId: string;
  userId: string;
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  excludeBookingId?: string; // the booking being moved, so it doesn't conflict with itself
  excludeSessionId?: string; // the class session being moved
}

/**
 * True when the team member has a booking or runs a class session that
 * overlaps [startTime, endTime). Deleted ones don't count, and neither do
 * cancelled or no-show bookings, or cancelled class sessions. Times are compared as UTC instants.
 */
export async function providerIsBusy(
  db: Kysely<PikSlotsDatabase>,
  query: ProviderBusyQuery,
): Promise<boolean> {
  const start = new Date(query.startTime);
  const end = new Date(query.endTime);

  let bookings = db
    .selectFrom('bookings')
    .select('id')
    .where('business_id', '=', query.businessId)
    .where('user_id', '=', query.userId)
    .where('is_deleted', '=', false)
    .where('status', 'not in', [...SLOT_FREEING_BOOKING_STATUSES])
    .where('booking_start_time', '<', end)
    .where('booking_end_time', '>', start);
  if (query.excludeBookingId)
    bookings = bookings.where('id', '!=', query.excludeBookingId);

  if ((await bookings.limit(1).executeTakeFirst()) !== undefined) return true;

  let sessions = db
    .selectFrom('class_sessions')
    .select('id')
    .where('business_id', '=', query.businessId)
    .where('user_id', '=', query.userId)
    .where('is_deleted', '=', false)
    .where('label', 'is distinct from', CANCELLED_CLASS_SESSION_LABEL)
    .where('start_time', '<', end)
    .where('end_time', '>', start);
  if (query.excludeSessionId)
    sessions = sessions.where('id', '!=', query.excludeSessionId);

  return (await sessions.limit(1).executeTakeFirst()) !== undefined;
}
