import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  Result,
  Service,
  ServiceAlreadyExistsError,
  ServiceNotFoundError,
  ServiceRepository,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { isUniqueViolation } from '../../../shared/database/helpers/postgres.errors';
import { ServicePersistenceMapper } from '../mappers/service.database.mapper';

const titleTaken = (service: Service): ServiceAlreadyExistsError => ({
  kind: 'service_already_exists',
  title: service.title,
  businessId: service.businessId,
  message: `A service titled '${service.title}' already exists for this business`,
  timestamp: new Date(),
});

@Injectable()
export class ServiceRepositoryImpl implements ServiceRepository {
  private readonly mapper = new ServicePersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    service: Service,
  ): Promise<Result<void, ServiceAlreadyExistsError | InfrastructureError>> {
    try {
      await this.db
        .insertInto('services')
        .values(this.mapper.domainToPersistence(service))
        .execute();
      return ok(undefined);
    } catch (cause) {
      if (isUniqueViolation(cause)) return err(titleTaken(service));

      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save service',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findById(
    id: string,
  ): Promise<
    Result<Service | null, ServiceNotFoundError | InfrastructureError>
  > {
    try {
      const row = await this.db
        .selectFrom('services')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      return ok(this.mapper.persistenceToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find service by id',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByBusiness(
    businessId: string,
  ): Promise<Result<Service[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('services')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();

      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find services by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async update(
    service: Service,
  ): Promise<
    Result<
      void,
      ServiceNotFoundError | ServiceAlreadyExistsError | InfrastructureError
    >
  > {
    try {
      const result = await this.db
        .updateTable('services')
        .set(this.mapper.domainToPersistence(service))
        .where('id', '=', service.id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0)) {
        return err<ServiceNotFoundError>({
          kind: 'service_not_found',
          by: 'id',
          value: service.id,
          message: `Service not found against ${service.id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      if (isUniqueViolation(cause)) return err(titleTaken(service));

      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to update service',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async delete(
    id: string,
    deletedBy: string,
  ): Promise<Result<void, ServiceNotFoundError | InfrastructureError>> {
    try {
      const deleted = await this.db.transaction().execute(async (trx) => {
        const now = new Date();
        const result = await trx
          .updateTable('services')
          .set({
            is_deleted: true,
            deleted_at: now,
            deleted_by: deletedBy,
            updated_at: now,
            updated_by: deletedBy,
          })
          .where('id', '=', id)
          .where('is_deleted', '=', false)
          .executeTakeFirst();

        if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0))
          return false;

        // the service row stays for its past bookings, so the cascade that
        // removed these on a hard delete no longer runs
        await trx
          .deleteFrom('service_user_assignments')
          .where('service_id', '=', id)
          .execute();
        await trx
          .deleteFrom('service_group_assignments')
          .where('service_id', '=', id)
          .execute();

        return true;
      });

      if (!deleted) {
        return err<ServiceNotFoundError>({
          kind: 'service_not_found',
          by: 'id',
          value: id,
          message: `Service not found against ${id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to delete service',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async existsByTitle(
    title: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('services')
        .select('id')
        .where('title', '=', title)
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      return ok(row !== undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check service existence by title',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async allBelongToBusiness(
    ids: string[],
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return ok(true);

    try {
      const row = await this.db
        .selectFrom('services')
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .where('id', 'in', uniqueIds)
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirstOrThrow();

      return ok(Number(row.total) === uniqueIds.length);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check that services belong to the business',
        timestamp: new Date(),
        cause,
      });
    }
  }
}
