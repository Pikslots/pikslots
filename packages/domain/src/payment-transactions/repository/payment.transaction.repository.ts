import type { InfrastructureError, Result } from '../../shared';
import type { PaymentTransactionNotFoundError } from '../errors';
import type { PaymentTransaction, PaymentTarget } from '../payment.transaction.entity';
import type { PaymentStatus } from '../../payment-providers/types';

export interface FindPaymentTransactionsPageQuery {
  businessId: string;
  /** Leave out for every status. */
  status?: PaymentStatus;
  /** Created at or after, ISO 8601 UTC. */
  from?: string;
  /** Created before, ISO 8601 UTC. */
  to?: string;
  /** The `nextCursor` of the previous page; leave out for the first page. */
  cursor?: string | null;
  limit: number;
}

/** Newest first. `nextCursor` is null on the last page. */
export interface PaymentTransactionsPage {
  transactions: PaymentTransaction[];
  nextCursor: string | null;
}

export interface PaymentTransactionRepository {
  save(payment: PaymentTransaction): Promise<Result<void, InfrastructureError>>;
  update(
    payment: PaymentTransaction,
  ): Promise<Result<void, PaymentTransactionNotFoundError | InfrastructureError>>;
  /**
   * Saves `payment` only if the stored row was last updated at
   * `previousUpdatedAt`. False when another writer got there first: the
   * caller re-reads instead of applying the same change twice.
   */
  updateIfUnchanged(
    payment: PaymentTransaction,
    previousUpdatedAt: Date,
  ): Promise<Result<boolean, InfrastructureError>>;
  findById(id: string): Promise<Result<PaymentTransaction | null, InfrastructureError>>;
  findByProviderPaymentId(
    providerPaymentId: string,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>>;
  /** The newest payment for a booking or class seat. */
  findLatestForTarget(
    target: PaymentTarget,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>>;
  /** Every payment for the given bookings, newest first, for showing on booking lists. */
  findLatestForBookings(
    bookingIds: readonly string[],
  ): Promise<Result<PaymentTransaction[], InfrastructureError>>;
  findPage(
    query: FindPaymentTransactionsPageQuery,
  ): Promise<Result<PaymentTransactionsPage, InfrastructureError>>;
  /**
   * Pending payments whose hold ran out before `before`, across businesses,
   * ordered by id after `afterId`. For the reconciliation scheduler.
   */
  findExpiredPending(query: {
    before: Date;
    afterId: string | null;
    limit: number;
  }): Promise<Result<PaymentTransaction[], InfrastructureError>>;
}

export const IPaymentTransactionRepository = Symbol('IPaymentTransactionRepository');
