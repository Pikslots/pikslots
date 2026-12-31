import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  FindPaymentTransactionsPageQuery,
  InfrastructureError,
  PaymentTransaction,
  PaymentTransactionNotFoundError,
  PaymentTransactionRepository,
  PaymentTransactionsPage,
  PaymentTarget,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { PaymentTransactionMapper } from '../mappers/payment.transaction.database.mapper';
import {
  decodeCursor,
  encodeCursor,
  infrastructure,
} from '../../../shared/database/repository.helpers';

@Injectable()
export class PaymentTransactionRepositoryImpl implements PaymentTransactionRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    payment: PaymentTransaction,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .insertInto('payment_transactions')
        .values(PaymentTransactionMapper.toPersistence(payment))
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to save payment', cause));
    }
  }

  async update(
    payment: PaymentTransaction,
  ): Promise<
    Result<void, PaymentTransactionNotFoundError | InfrastructureError>
  > {
    try {
      const result = await this.db
        .updateTable('payment_transactions')
        .set(PaymentTransactionMapper.toPersistence(payment))
        .where('id', '=', payment.id)
        .executeTakeFirst();
      if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0))
        return err<PaymentTransactionNotFoundError>({
          kind: 'payment_transaction_not_found',
          by: 'id',
          value: payment.id,
          message: `Payment not found for id: ${payment.id}`,
          timestamp: new Date(),
        });
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to update payment', cause));
    }
  }

  async updateIfUnchanged(
    payment: PaymentTransaction,
    previousUpdatedAt: Date,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const result = await this.db
        .updateTable('payment_transactions')
        .set(PaymentTransactionMapper.toPersistence(payment))
        .where('id', '=', payment.id)
        .where('updated_at', '=', previousUpdatedAt)
        .executeTakeFirst();
      return ok(Number(result.numUpdatedRows ?? 0) > 0);
    } catch (cause) {
      return err(infrastructure('Failed to update payment', cause));
    }
  }

  async findById(
    id: string,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();
      return ok(row ? PaymentTransactionMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment', cause));
    }
  }

  async findByProviderPaymentId(
    providerPaymentId: string,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('provider_payment_id', '=', providerPaymentId)
        .executeTakeFirst();
      return ok(row ? PaymentTransactionMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment', cause));
    }
  }

  async findLatestForTarget(
    target: PaymentTarget,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>> {
    try {
      let select = this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('is_deleted', '=', false);
      select =
        target.kind === 'booking'
          ? select.where('booking_id', '=', target.bookingId)
          : select
              .where('class_session_id', '=', target.classSessionId)
              .where('customer_id', '=', target.customerId);
      const row = await select
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirst();
      return ok(row ? PaymentTransactionMapper.toDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find payment', cause));
    }
  }

  async findLatestForBookings(
    bookingIds: readonly string[],
  ): Promise<Result<PaymentTransaction[], InfrastructureError>> {
    if (bookingIds.length === 0) return ok([]);
    try {
      const rows = await this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('booking_id', 'in', [...bookingIds])
        .where('is_deleted', '=', false)
        .orderBy('created_at', 'desc')
        .execute();
      return ok(rows.map((row) => PaymentTransactionMapper.toDomain(row)));
    } catch (cause) {
      return err(infrastructure('Failed to find payments', cause));
    }
  }

  async findPage(
    query: FindPaymentTransactionsPageQuery,
  ): Promise<Result<PaymentTransactionsPage, InfrastructureError>> {
    try {
      const cursor = decodeCursor(query.cursor);
      let select = this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('business_id', '=', query.businessId)
        .where('is_deleted', '=', false);

      if (query.status) select = select.where('status', '=', query.status);
      if (query.from)
        select = select.where('created_at', '>=', new Date(query.from));
      if (query.to)
        select = select.where('created_at', '<', new Date(query.to));
      if (cursor)
        select = select.where((eb) =>
          eb(
            eb.refTuple('created_at', 'id'),
            '<',
            eb.tuple(cursor.createdAt, cursor.id),
          ),
        );

      // one extra row tells whether there is another page
      const rows = await select
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(query.limit + 1)
        .execute();

      const pageRows = rows.slice(0, query.limit);
      const last = pageRows.at(-1);
      return ok({
        transactions: pageRows.map((row) =>
          PaymentTransactionMapper.toDomain(row),
        ),
        nextCursor:
          rows.length > query.limit && last
            ? encodeCursor({ createdAt: last.created_at, id: last.id })
            : null,
      });
    } catch (cause) {
      return err(infrastructure('Failed to find payments', cause));
    }
  }

  async findExpiredPending(query: {
    before: Date;
    afterId: string | null;
    limit: number;
  }): Promise<Result<PaymentTransaction[], InfrastructureError>> {
    try {
      let select = this.db
        .selectFrom('payment_transactions')
        .selectAll()
        .where('status', '=', 'pending')
        .where('is_deleted', '=', false)
        .where('hold_expires_at', '<', query.before);
      if (query.afterId) select = select.where('id', '>', query.afterId);
      const rows = await select.orderBy('id').limit(query.limit).execute();
      return ok(rows.map((row) => PaymentTransactionMapper.toDomain(row)));
    } catch (cause) {
      return err(infrastructure('Failed to find expired payments', cause));
    }
  }
}
