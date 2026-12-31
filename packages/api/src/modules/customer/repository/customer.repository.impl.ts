import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  comparableCustomerPhone,
  normalizeCustomerEmail,
  Customer,
  CustomerAlreadyExistsError,
  CustomerNotFoundError,
  CustomerContactValues,
  CustomerImport,
  CustomerRepository,
  LatestBookingAnswers,
  InfrastructureError,
  Result,
  FullName,
} from '@pikslots/domain';
import { Kysely, sql } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { CustomerPersistenceMapper } from '../mappers/customer.database.mapper';
import { CustomerImportPersistenceMapper } from '../mappers/customer.import.database.mapper';

/** Customers read per page by streamAllByBusiness. */
const STREAM_PAGE_SIZE = 1000;

function hasPgErrorCode(cause: unknown): cause is { code: string } {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    typeof cause.code === 'string'
  );
}

/** The customer's value that collided, read from the name of the unique index. */
function duplicateCustomerError(
  cause: { code: string },
  customer: Customer,
): CustomerAlreadyExistsError {
  const index = (cause as { constraint?: unknown }).constraint;
  const field =
    typeof index === 'string' && index.includes('phone') ? 'phone' : 'email';

  return {
    kind: 'customer_already_exists',
    message: `A customer with this ${field} already exists for this business`,
    timestamp: new Date(),
    email: customer.email ?? '',
    businessId: customer.businessId,
  };
}

/**
 * primary_phone as `comparableCustomerPhone` reduces it: digits and a leading
 * `+`. Written exactly like the expression of idx_customer_business_id_phone_digits,
 * so the lookup can use that index.
 */
const COMPARABLE_PRIMARY_PHONE = sql`(case when btrim(primary_phone) like '+%' then '+' else '' end || regexp_replace(primary_phone, '[^0-9]', '', 'g'))`;

@Injectable()
export class CustomerRepositoryImpl implements CustomerRepository {
  private readonly mapper = new CustomerPersistenceMapper();
  private readonly importMapper = new CustomerImportPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async findCustomerListByBusiness(businessId: string): Promise<
    Result<
      {
        id: string;
        fullName: FullName;
        profileImageUrl: string | null;
        email: string | null;
      }[],
      InfrastructureError
    >
  > {
    try {
      const rows = await this.db
        .selectFrom('customers')
        .select(['id', 'first_name', 'last_name', 'email', 'profile_image_url'])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        // Alphabetical, ignoring case; id keeps customers with the same name in a stable order.
        .orderBy(sql`lower(first_name)`)
        .orderBy(sql`lower(last_name)`)
        .orderBy('id')
        .execute();

      return ok(
        rows.map((row) => {
          return {
            id: row.id,
            fullName: { firstName: row.first_name, lastName: row.last_name },
            email: row.email,
            profileImageUrl: row.profile_image_url,
          };
        }),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find customers by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async debounceCustomerSearchByBusiness(
    businessId: string,
    searchString: string,
  ): Promise<
    Result<
      | {
          id: string;
          fullName: FullName;
          profileImageUrl: string | null;
          email: string | null;
        }[]
      | null,
      InfrastructureError
    >
  > {
    try {
      const customers = await this.db
        .selectFrom('customers')
        .select(['id', 'first_name', 'last_name', 'email', 'profile_image_url'])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .where((eb) =>
          eb.or([
            eb('first_name', 'ilike', `${searchString}%`),
            eb('email', 'ilike', `${searchString}%`),
            eb('primary_phone', 'ilike', `${searchString}%`),
          ]),
        )
        .limit(10)
        .execute();

      if (customers.length > 0) {
        return ok(
          customers.map((customer) => ({
            id: customer.id,
            fullName: {
              firstName: customer.first_name,
              lastName: customer.last_name,
            },
            email: customer.email,
            profileImageUrl: customer.profile_image_url,
          })),
        );
      }

      return ok(null);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'failed to get customers',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async save(
    customer: Customer,
  ): Promise<Result<void, CustomerAlreadyExistsError | InfrastructureError>> {
    try {
      await this.db
        .insertInto('customers')
        .values(this.mapper.domainToPersistence(customer))
        .execute();
      return ok(undefined);
    } catch (cause) {
      if (hasPgErrorCode(cause) && cause.code === '23505')
        return err(duplicateCustomerError(cause, customer));

      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save customer',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findById(
    id: string,
  ): Promise<
    Result<Customer | null, CustomerNotFoundError | InfrastructureError>
  > {
    try {
      const row = await this.db
        .selectFrom('customers')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      return ok(this.mapper.persistenceToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find customer by id',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByBusiness(
    businessId: string,
  ): Promise<Result<Customer[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('customers')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find customers by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  // Keyset pagination on the uuidv7 id: no cursor driver needed, flat memory,
  // and roughly creation order.
  async *streamAllByBusiness(businessId: string): AsyncIterable<Customer> {
    let lastId: string | null = null;

    for (;;) {
      let query = this.db
        .selectFrom('customers')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .orderBy('id')
        .limit(STREAM_PAGE_SIZE);
      if (lastId) query = query.where('id', '>', lastId);

      const rows = await query.execute();
      for (const row of rows) yield this.mapper.persistenceToDomain(row);

      if (rows.length < STREAM_PAGE_SIZE) return;
      lastId = rows[rows.length - 1].id;
    }
  }

  // Array parameters (`= any($1::text[])`) instead of IN lists keep the query
  // far below Postgres's 65,535 bind parameter limit however many rows a chunk has.
  async findContactConflicts(
    businessId: string,
    values: CustomerContactValues,
    excludeCustomerId?: string,
  ): Promise<Result<CustomerContactValues, InfrastructureError>> {
    const found: CustomerContactValues = {
      emails: [],
      additionalEmails: [],
      primaryPhones: [],
      additionalPhones: [],
    };

    const checks = [
      values.emails.length > 0 &&
        sql<boolean>`lower(email) = any(${values.emails}::text[])`,
      values.additionalEmails.length > 0 &&
        sql<boolean>`lower(additional_email) = any(${values.additionalEmails}::text[])`,
      values.primaryPhones.length > 0 &&
        sql<boolean>`primary_phone = any(${values.primaryPhones}::text[])`,
      values.additionalPhones.length > 0 &&
        sql<boolean>`additional_phone = any(${values.additionalPhones}::text[])`,
    ].filter((check) => check !== false);

    if (checks.length === 0) return ok(found);

    try {
      const rows = await this.db
        .selectFrom('customers')
        .select([
          'email',
          'additional_email',
          'primary_phone',
          'additional_phone',
        ])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .$if(excludeCustomerId !== undefined, (query) =>
          query.where('id', '!=', excludeCustomerId!),
        )
        .where((eb) => eb.or(checks))
        .execute();

      const emails = new Set(values.emails);
      const additionalEmails = new Set(values.additionalEmails);
      const primaryPhones = new Set(values.primaryPhones);
      const additionalPhones = new Set(values.additionalPhones);

      for (const row of rows) {
        const email = row.email?.toLowerCase();
        const additionalEmail = row.additional_email?.toLowerCase();
        if (email && emails.has(email)) found.emails.push(email);
        if (additionalEmail && additionalEmails.has(additionalEmail))
          found.additionalEmails.push(additionalEmail);
        if (row.primary_phone && primaryPhones.has(row.primary_phone))
          found.primaryPhones.push(row.primary_phone);
        if (row.additional_phone && additionalPhones.has(row.additional_phone))
          found.additionalPhones.push(row.additional_phone);
      }

      return ok(found);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to look up existing customer contacts',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async saveImportChunk(
    customers: Customer[],
    progress: (insertedIds: Set<string>) => CustomerImport,
  ): Promise<Result<CustomerImport, InfrastructureError>> {
    try {
      const saved = await this.db.transaction().execute(async (trx) => {
        // A bare ON CONFLICT DO NOTHING also covers the partial unique indexes
        // (additional email and phone), so a customer added concurrently with
        // one of those is skipped, not fatal.
        const inserted =
          customers.length > 0
            ? await trx
                .insertInto('customers')
                .values(
                  customers.map((c) => this.mapper.domainToPersistence(c)),
                )
                .onConflict((oc) => oc.doNothing())
                .returning('id')
                .execute()
            : [];

        const customerImport = progress(new Set(inserted.map((row) => row.id)));

        await trx
          .updateTable('customer_imports')
          .set(this.importMapper.domainToPersistence(customerImport))
          .where('id', '=', customerImport.id)
          .execute();

        return customerImport;
      });

      return ok(saved);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save customer import chunk',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async update(
    customer: Customer,
  ): Promise<
    Result<
      void,
      CustomerNotFoundError | CustomerAlreadyExistsError | InfrastructureError
    >
  > {
    try {
      const result = await this.db
        .updateTable('customers')
        .set(this.mapper.domainToPersistence(customer))
        .where('id', '=', customer.id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0)) {
        return err<CustomerNotFoundError>({
          kind: 'customer_not_found',
          by: 'id',
          value: customer.id,
          message: `Customer not found against ${customer.id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      if (hasPgErrorCode(cause) && cause.code === '23505')
        return err(duplicateCustomerError(cause, customer));

      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to update customer',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async delete(
    id: string,
  ): Promise<Result<void, CustomerNotFoundError | InfrastructureError>> {
    try {
      const result = await this.db
        .deleteFrom('customers')
        .where('id', '=', id)
        .executeTakeFirst();

      if (!result.numDeletedRows || result.numDeletedRows === BigInt(0)) {
        return err<CustomerNotFoundError>({
          kind: 'customer_not_found',
          by: 'id',
          value: id,
          message: `Customer not found against ${id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to delete customer',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async existsByEmail(
    email: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('customers')
        .select('id')
        .where('email', '=', email)
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      return ok(row !== undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check customer existence by email',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findByEmailAndPhone(
    businessId: string,
    email: string | null,
    phone: string | null,
  ): Promise<Result<Customer | null, InfrastructureError>> {
    const emailToMatch = normalizeCustomerEmail(email);
    const phoneToMatch = comparableCustomerPhone(phone);
    if (!emailToMatch && !phoneToMatch) return ok(null);

    try {
      const row = await this.db
        .selectFrom('customers')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .where(
          emailToMatch
            ? sql<boolean>`lower(email) = ${emailToMatch}`
            : sql<boolean>`email is null`,
        )
        .where(
          phoneToMatch
            ? sql<boolean>`${COMPARABLE_PRIMARY_PHONE} = ${phoneToMatch}`
            : sql<boolean>`primary_phone is null`,
        )
        .orderBy('created_at')
        .limit(1)
        .executeTakeFirst();

      return ok(row ? this.mapper.persistenceToDomain(row) : null);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find customer by email and phone',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findLatestBookingAnswers(
    customerId: string,
  ): Promise<Result<LatestBookingAnswers | null, InfrastructureError>> {
    try {
      // The newest appointment with answers and the newest class seat with
      // answers; whichever was booked last wins.
      const [appointment, seat] = await Promise.all([
        this.db
          .selectFrom('bookings')
          .select([
            'booking_id as bookingRef',
            sql<string>`service_snapshot->>'title'`.as('title'),
            'booking_start_time as startTime',
            'custom_field_answers as answers',
            'created_at as bookedAt',
          ])
          .where('customer_id', '=', customerId)
          .where('is_deleted', '=', false)
          .where(sql<number>`jsonb_array_length(custom_field_answers)`, '>', 0)
          .orderBy('created_at', 'desc')
          .limit(1)
          .executeTakeFirst(),
        this.db
          .selectFrom('class_session_guests')
          .innerJoin(
            'class_sessions',
            'class_sessions.id',
            'class_session_guests.class_session_id',
          )
          .select([
            'class_session_guests.booking_ref as bookingRef',
            'class_sessions.title as title',
            'class_sessions.start_time as startTime',
            'class_session_guests.custom_field_answers as answers',
            'class_session_guests.created_at as bookedAt',
          ])
          .where('class_session_guests.customer_id', '=', customerId)
          .where('class_sessions.is_deleted', '=', false)
          .where(
            sql<number>`jsonb_array_length(class_session_guests.custom_field_answers)`,
            '>',
            0,
          )
          .orderBy('class_session_guests.created_at', 'desc')
          .limit(1)
          .executeTakeFirst(),
      ]);

      const latest =
        appointment && seat
          ? appointment.bookedAt >= seat.bookedAt
            ? appointment
            : seat
          : (appointment ?? seat);
      if (!latest) return ok(null);

      return ok({
        bookingRef: latest.bookingRef,
        title: latest.title,
        startTime: latest.startTime.toISOString(),
        answers: latest.answers,
      });
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find the latest booking answers',
        timestamp: new Date(),
        cause,
      });
    }
  }
}
