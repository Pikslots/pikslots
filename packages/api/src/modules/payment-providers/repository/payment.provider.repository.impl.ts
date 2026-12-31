import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentProvider,
  PaymentProviderExistsError,
  PaymentProviderRepository,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { PaymentProviderMapper } from '../mappers/payment.provider.database.mapper';
import {
  infrastructure,
  isUniqueViolation,
} from '../../../shared/database/repository.helpers';

@Injectable()
export class PaymentProviderRepositoryImpl implements PaymentProviderRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    provider: PaymentProvider,
  ): Promise<Result<void, PaymentProviderExistsError | InfrastructureError>> {
    try {
      await this.db
        .insertInto('payment_providers')
        .values(PaymentProviderMapper.toPersistence(provider))
        .execute();
      return ok(undefined);
    } catch (cause) {
      if (isUniqueViolation(cause))
        return err<PaymentProviderExistsError>({
          kind: 'payment_provider_exists',
          businessId: provider.businessId,
          message: 'This business already has a YooKassa shop connected',
          timestamp: new Date(),
        });
      return err(infrastructure('Failed to save payment provider', cause));
    }
  }

  async update(
    provider: PaymentProvider,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .updateTable('payment_providers')
        .set(PaymentProviderMapper.toPersistence(provider))
        .where('id', '=', provider.id)
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to update payment provider', cause));
    }
  }

  async findById(
    id: string,
  ): Promise<Result<PaymentProvider | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_providers')
        .selectAll()
        .where('id', '=', id)
        .executeTakeFirst();
      return ok(row ? PaymentProviderMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment provider', cause));
    }
  }

  async findActiveByBusiness(
    businessId: string,
  ): Promise<Result<PaymentProvider | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_providers')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirst();
      return ok(row ? PaymentProviderMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment provider', cause));
    }
  }

  async findOAuthExpiringBefore(query: {
    before: Date;
    afterId: string | null;
    limit: number;
  }): Promise<Result<PaymentProvider[], InfrastructureError>> {
    try {
      let select = this.db
        .selectFrom('payment_providers')
        .selectAll()
        .where('is_deleted', '=', false)
        .where('mode', '=', 'oauth')
        .where('credentials_expire_at', '<', query.before);
      if (query.afterId) select = select.where('id', '>', query.afterId);
      const rows = await select.orderBy('id').limit(query.limit).execute();
      return ok(rows.map((row) => PaymentProviderMapper.toDomain(row)));
    } catch (cause) {
      return err(
        infrastructure('Failed to find expiring payment providers', cause),
      );
    }
  }
}
