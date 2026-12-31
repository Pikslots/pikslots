import { type Kysely, sql } from 'kysely';
import { PikSlotsDatabase } from '../schema';

/**
 * Two customers of a business may now share an email or a phone number: a
 * booking page visitor is only taken for an existing customer when both are
 * the same, so a family member booking with the same phone becomes their own
 * customer. The unique indexes on email and primary_phone give way to plain
 * ones on the values as they are compared: the email in lower case, the phone
 * reduced to its digits and a leading `+`.
 *
 * Emails are lower-cased once here, as they are on every save from now on.
 */
export async function up(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropIndex('idx_customer_business_id_email_active').execute();
  await db.schema
    .dropIndex('idx_customer_business_id_primary_phone_active')
    .execute();

  await sql`update customers set email = lower(btrim(email)) where email is not null and email <> lower(btrim(email))`.execute(
    db,
  );

  await sql`create index idx_customer_business_id_email_lower on customers (business_id, lower(email)) where is_deleted = false and email is not null`.execute(
    db,
  );

  // The expression is repeated in CustomerRepositoryImpl; keep the two alike.
  await sql`create index idx_customer_business_id_phone_digits on customers (business_id, (case when btrim(primary_phone) like '+%' then '+' else '' end || regexp_replace(primary_phone, '[^0-9]', '', 'g'))) where is_deleted = false and primary_phone is not null`.execute(
    db,
  );
}

// Fails if two active customers of a business share an email or phone by now.
export async function down(db: Kysely<PikSlotsDatabase>): Promise<void> {
  await db.schema.dropIndex('idx_customer_business_id_phone_digits').execute();
  await db.schema.dropIndex('idx_customer_business_id_email_lower').execute();

  await db.schema
    .createIndex('idx_customer_business_id_email_active')
    .on('customers')
    .columns(['business_id', 'email'])
    .unique()
    .where(sql.ref('is_deleted'), '=', false)
    .where(sql.ref('email'), 'is not', null)
    .execute();

  await db.schema
    .createIndex('idx_customer_business_id_primary_phone_active')
    .on('customers')
    .columns(['business_id', 'primary_phone'])
    .unique()
    .where(sql.ref('is_deleted'), '=', false)
    .where(sql.ref('primary_phone'), 'is not', null)
    .execute();
}
