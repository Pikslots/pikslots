import { Inject, Injectable } from '@nestjs/common';
import {
  CustomerImport,
  CustomerImportRepository,
  err,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { CustomerImportPersistenceMapper } from '../mappers/customer.import.database.mapper';

const infrastructure = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

@Injectable()
export class CustomerImportRepositoryImpl implements CustomerImportRepository {
  private readonly mapper = new CustomerImportPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    customerImport: CustomerImport,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .insertInto('customer_imports')
        .values(this.mapper.domainToPersistence(customerImport))
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to save customer import', cause));
    }
  }

  async update(
    customerImport: CustomerImport,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .updateTable('customer_imports')
        .set(this.mapper.domainToPersistence(customerImport))
        .where('id', '=', customerImport.id)
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to update customer import', cause));
    }
  }

  async findById(
    id: string,
  ): Promise<Result<CustomerImport | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('customer_imports')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return ok(row ? this.mapper.persistenceToDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find customer import', cause));
    }
  }

  async findUnfinishedByBusiness(
    businessId: string,
  ): Promise<Result<CustomerImport[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('customer_imports')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('status', 'in', ['awaiting_upload', 'queued', 'processing'])
        .execute();
      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err(
        infrastructure('Failed to find unfinished customer imports', cause),
      );
    }
  }
}
