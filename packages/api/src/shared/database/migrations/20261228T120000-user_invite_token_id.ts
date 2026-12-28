import { type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Stores the id (jti) of the latest invite link sent to a user. Accepting or
 * requesting an OTP with an older link is refused, so a resend cancels the
 * links sent before it. Stays NULL for invites sent before this column, which
 * keep working until they expire.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema
    .alterTable('users')
    .addColumn('invite_token_id', 'uuid')
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.alterTable('users').dropColumn('invite_token_id').execute();
}
