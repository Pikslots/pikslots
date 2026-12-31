import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentSettings,
  PaymentSettingsRepository,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { PaymentSettingsMapper } from '../mappers/payment.settings.database.mapper';
import { infrastructure } from '../../../shared/database/repository.helpers';

@Injectable()
export class PaymentSettingsRepositoryImpl implements PaymentSettingsRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async findByBusiness(
    businessId: string,
  ): Promise<Result<PaymentSettings | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_settings')
        .selectAll()
        .where('business_id', '=', businessId)
        .executeTakeFirst();
      return ok(row ? PaymentSettingsMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment settings', cause));
    }
  }

  async upsert(
    settings: PaymentSettings,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      const values = PaymentSettingsMapper.toPersistence(settings);
      const { business_id: _businessId, ...changes } = values;
      void _businessId;
      await this.db
        .insertInto('payment_settings')
        .values(values)
        .onConflict((oc) => oc.column('business_id').doUpdateSet(changes))
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to save payment settings', cause));
    }
  }
}
