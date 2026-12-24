import { PaymentProviderRegistry } from 'src/shared/payment-providers';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  err,
  IPaymentTransactionRepository,
  IPaymentRefundRepository,
  ok,
  PaymentRefund,
} from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentTransaction,
  PaymentProvider,
  PaymentProviderNotFoundError,
  PaymentTransactionNotFoundError,
  PaymentTransactionRepository,
  ProviderCredentials,
  ProviderError,
  ProviderPayment,
  PaymentRefundRepository,
  Result,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import { PaymentTargetRepository } from '../repository/payment.target.repository';
import { PaymentCredentialsService } from 'src/modules/payment-providers/services/payment.credentials.service';
import { PaymentOwnerNotifier } from 'src/modules/payment-providers/services/payment.owner.notifier';
import { PaymentTransactionNotifier } from './payment.transaction.notifier';

export const SYSTEM = 'system';

export const paymentNotFound = (
  value: string,
  by: PaymentTransactionNotFoundError['by'] = 'id',
): PaymentTransactionNotFoundError => ({
  kind: 'payment_transaction_not_found',
  by,
  value,
  message: 'Payment not found',
  timestamp: new Date(),
});

type SyncError =
  | PaymentTransactionNotFoundError
  | PaymentProviderNotFoundError
  | ProviderError;

/** How many times a sync re-reads after losing a race with another writer. */
const MAX_ATTEMPTS = 3;

/**
 * Keeps our payments in step with the provider. Every change of state goes
 * through `apply`: it re-checks the provider's answer belongs to the payment,
 * saves only if nobody else changed the payment meanwhile, and only then
 * touches the booking and sends notifications — so a webhook, the booking
 * page's polling and the hold expiry job can run at the same time without
 * doing anything twice.
 */
@Injectable()
export class PaymentSyncService {
  private readonly logger = new Logger(PaymentSyncService.name);

  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentRefundRepository)
    private readonly refunds: PaymentRefundRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly targets: PaymentTargetRepository,
    private readonly notifier: PaymentTransactionNotifier,
    private readonly ownerNotifier: PaymentOwnerNotifier,
  ) {}

  /** Re-fetches the payment from the provider and applies it. */
  async sync(
    transactionId: string,
  ): Promise<Result<PaymentTransaction, SyncError>> {
    const found = await this.payments.findById(transactionId);
    if (!found.ok) return err(found.error);
    if (!found.value) return err(paymentNotFound(transactionId));
    const payment = found.value;
    if (!payment.providerPaymentId) return ok(payment);

    const loaded = await this.credentials.load(payment.providerId);
    if (!loaded.ok) return err(loaded.error);

    const fetched = await this.paymentProviders
      .get(loaded.value.credentials.name)
      .getPayment(loaded.value.credentials, payment.providerPaymentId);
    if (!fetched.ok) {
      await this.credentials.noteFailure(loaded.value.provider, fetched.error);
      return err(fetched.error);
    }
    return this.apply(payment, fetched.value, loaded.value);
  }

  /**
   * Applies what the provider says about `payment`. Refuses an answer whose
   * metadata names another business or payment.
   */
  async apply(
    payment: PaymentTransaction,
    remote: ProviderPayment,
    access: { provider: PaymentProvider; credentials: ProviderCredentials },
  ): Promise<Result<PaymentTransaction, SyncError>> {
    if (
      remote.providerPaymentId !== payment.providerPaymentId ||
      (remote.metadata.businessId &&
        remote.metadata.businessId !== payment.businessId) ||
      (remote.metadata.transactionId &&
        remote.metadata.transactionId !== payment.id)
    ) {
      this.logger.warn(
        `Provider payment ${remote.providerPaymentId} doesn't belong to payment ${payment.id}`,
      );
      return err(
        paymentNotFound(remote.providerPaymentId, 'provider_payment_id'),
      );
    }

    let current = payment;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // We gave up on this payment (hold ran out, or a new one replaced it),
      // but the customer paid anyway: give the money back.
      if (current.status === 'canceled' && remote.state.status !== 'canceled') {
        await this.reverseLatePayment(current, remote, access);
        return ok(current);
      }

      const next = current.applyProviderState(remote.state, SYSTEM);
      if (!next.ok) {
        this.logger.error(
          `Payment ${current.id}: ${next.error.message} (provider ${remote.providerPaymentId})`,
        );
        return ok(current);
      }
      if (next.value === current) return ok(current);

      const saved = await this.payments.updateIfUnchanged(
        next.value,
        current.updatedAt,
      );
      if (!saved.ok) return err(saved.error);
      if (saved.value) {
        await this.afterChange(current, next.value);
        return ok(next.value);
      }

      // someone else updated it first: start again from what they saved
      const reread = await this.payments.findById(current.id);
      if (!reread.ok) return err(reread.error);
      if (!reread.value) return err(paymentNotFound(current.id));
      current = reread.value;
    }
    return ok(current);
  }

  /**
   * Marks a payment cancelled on our side (its hold ran out) and frees the
   * booking if payment was required. Returns null if another writer changed
   * it first: the caller re-syncs.
   */
  async cancelLocally(
    payment: PaymentTransaction,
    reason: string,
  ): Promise<Result<PaymentTransaction | null, InfrastructureError>> {
    const canceled = payment.cancel(reason, SYSTEM);
    if (!canceled.ok || canceled.value === payment) return ok(payment);
    const saved = await this.payments.updateIfUnchanged(
      canceled.value,
      payment.updatedAt,
    );
    if (!saved.ok) return err(saved.error);
    if (!saved.value) return ok(null);
    await this.afterChange(payment, canceled.value);
    return ok(canceled.value);
  }

  /** The booking's payment status, the slot, and who is told. */
  private async afterChange(
    before: PaymentTransaction,
    after: PaymentTransaction,
  ): Promise<void> {
    const wasPaid = before.isPaid;

    if (after.status === 'canceled' && before.status !== 'canceled') {
      let released = false;
      if (after.holdsSlot && before.status === 'pending') {
        const result = await this.targets.release(after.target, SYSTEM);
        released = result.ok && result.value;
        if (!result.ok)
          this.logger.warn(
            `Failed to release booking ${after.bookingRef}: ${JSON.stringify(result.error)}`,
          );
      }
      if (!released) await this.setStatus(after);
      // the customer only hears about a payment of theirs that didn't go
      // through, not about the business cancelling an authorization
      if (before.status === 'pending')
        await this.notifier.paymentFailed(after, released);
      return;
    }

    await this.setStatus(after);
    if (after.isPaid && !wasPaid) await this.notifier.paymentSucceeded(after);
  }

  private async setStatus(payment: PaymentTransaction): Promise<void> {
    const set = await this.targets.setPaymentStatus(
      payment.target,
      payment.bookingPaymentStatus,
    );
    if (!set.ok)
      this.logger.warn(
        `Failed to set the payment status of booking ${payment.bookingRef}: ${JSON.stringify(set.error)}`,
      );
  }

  /**
   * Money came in for a payment we had already given up on: an authorization
   * is cancelled, a captured payment is refunded in full. Idempotent, as the
   * keys are derived from the payment.
   */
  private async reverseLatePayment(
    payment: PaymentTransaction,
    remote: ProviderPayment,
    access: { provider: PaymentProvider; credentials: ProviderCredentials },
  ): Promise<void> {
    const providerPaymentId = remote.providerPaymentId;
    if (remote.state.status === 'waiting_for_capture') {
      const canceled = await this.paymentProviders
        .get(access.credentials.name)
        .cancelPayment(access.credentials, providerPaymentId, {
          idempotenceKey: `${payment.id}-late-cancel`,
        });
      if (!canceled.ok) {
        await this.credentials.noteFailure(access.provider, canceled.error);
        this.logger.error(
          `Failed to cancel late payment ${payment.id}: ${JSON.stringify(canceled.error)}`,
        );
      }
      return;
    }
    if (remote.state.status !== 'succeeded') return;

    const refundId = uuidv7();
    const refund = PaymentRefund.create({
      id: refundId,
      transactionId: payment.id,
      businessId: payment.businessId,
      amount: remote.state.amount,
      currency: payment.currency,
      reason: 'Paid after the booking was released',
      createdBy: SYSTEM,
    });
    if (!refund.ok) return;
    const created = await this.paymentProviders
      .get(access.credentials.name)
      .createRefund(access.credentials, {
        // one automatic refund per payment, however many times this runs
        idempotenceKey: `${payment.id}-late-refund`,
        providerPaymentId,
        amount: { value: remote.state.amount, currency: payment.currency },
        description: `Booking ${payment.bookingRef} was released before payment`,
        receipt: null,
      });
    if (!created.ok) {
      await this.credentials.noteFailure(access.provider, created.error);
      this.logger.error(
        `Failed to refund late payment ${payment.id}: ${JSON.stringify(created.error)}`,
      );
      return;
    }
    const known = await this.refunds.findByProviderRefundId(
      created.value.providerRefundId,
    );
    if (known.ok && known.value) return;
    const stored = refund.value.applyProviderState(
      {
        providerRefundId: created.value.providerRefundId,
        status: created.value.status,
      },
      SYSTEM,
    );
    const saved = await this.refunds.save(stored);
    if (!saved.ok)
      this.logger.error(
        `Failed to record the refund of late payment ${payment.id}: ${JSON.stringify(saved.error)}`,
      );
    await this.ownerNotifier.notifyOwner(payment.businessId, {
      heading: `A late payment for booking ${payment.bookingRef} was refunded`,
      intro: `The customer paid ${remote.state.amount} ${payment.currency} after the booking had been released, so the money was refunded automatically.`,
    });
  }
}
