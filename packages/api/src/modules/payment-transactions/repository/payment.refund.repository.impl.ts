import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentRefund,
  PaymentRefundRepository,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { PaymentRefundMapper } from '../mappers/payment.transaction.database.mapper';
import { infrastructure } from '../../../shared/database/repository.helpers';

@Injectable()
export class PaymentRefundRepositoryImpl implements PaymentRefundRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    refund: PaymentRefund,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .insertInto('payment_refunds')
        .values(PaymentRefundMapper.toPersistence(refund))
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to save refund', cause));
    }
  }

  async update(
    refund: PaymentRefund,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .updateTable('payment_refunds')
        .set(PaymentRefundMapper.toPersistence(refund))
        .where('id', '=', refund.id)
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to update refund', cause));
    }
  }

  async findByProviderRefundId(
    providerRefundId: string,
  ): Promise<Result<PaymentRefund | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_refunds')
        .selectAll()
        .where('provider_refund_id', '=', providerRefundId)
        .executeTakeFirst();
      return ok(row ? PaymentRefundMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find refund', cause));
    }
  }

  async findByPayments(
    paymentIds: readonly string[],
  ): Promise<Result<PaymentRefund[], InfrastructureError>> {
    if (paymentIds.length === 0) return ok([]);
    try {
      const rows = await this.db
        .selectFrom('payment_refunds')
        .selectAll()
        .where('transaction_id', 'in', [...paymentIds])
        .orderBy('created_at')
        .execute();
      return ok(rows.map((row) => PaymentRefundMapper.toDomain(row)));
    } catch (cause) {
      return err(infrastructure('Failed to find refunds', cause));
    }
  }
}
