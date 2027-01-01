import { sql, type Kysely } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Deleting a service now keeps its row (soft delete), so its past bookings
 * still point at it. The title has to stay unique only among services that
 * aren't deleted, or a deleted service would block reusing its title.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropIndex('idx_service_business_id_title').execute();

  await db.schema
    .createIndex('idx_service_business_id_title')
    .on('services')
    .columns(['business_id', 'title'])
    .unique()
    .where(sql.ref('is_deleted'), '=', false)
    .execute();
}

export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropIndex('idx_service_business_id_title').execute();

  await db.schema
    .createIndex('idx_service_business_id_title')
    .on('services')
    .columns(['business_id', 'title'])
    .unique()
    .execute();
}
