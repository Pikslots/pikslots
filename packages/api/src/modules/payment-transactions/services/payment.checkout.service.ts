import { PaymentProviderRegistry } from '../../../shared/payment-providers';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  err,
  IPaymentTransactionRepository,
  ok,
  PaymentTransaction,
} from '@pikslots/domain';
import type {
  CheckoutPayment,
  InfrastructureError,
  PaymentProvider,
  PaymentContact,
  PaymentKind,
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
  PaymentTransactionRepository,
  PaymentSettings,
  PaymentTarget,
  ProviderCredentials,
  ReceiptPaymentMode,
  Result,
  ValidationError,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { v7 as uuidv7 } from 'uuid';
import { PAYMENT_TRANSACTION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_TRANSACTION_JOBS,
  paymentTransactionJobIds,
  type PaymentTransactionIdJobData,
} from '../../../shared/queue/jobs';
import { PaymentTargetRepository } from '../repository/payment.target.repository';
import { PaymentCredentialsService } from '../../payment-providers/services/payment.credentials.service';
import { buildReceipt } from './payment.receipt';
import { SYSTEM } from './payment.sync.service';

/** The expiry job runs a little after the hold, so a payment made at the last second is seen. */
const EXPIRY_GRACE_MS = 30_000;

export interface CheckoutInput {
  settings: PaymentSettings;
  provider: PaymentProvider;
  credentials: ProviderCredentials;
  target: PaymentTarget;
  bookingRef: string;
  contact: PaymentContact;
  amount: string;
  kind: PaymentKind;
  paymentMode: ReceiptPaymentMode;
  holdsSlot: boolean;
  /** The service or class title. */
  title: string;
  createdBy: string;
}

/**
 * Creates a payment at the provider for the checkout widget: saves our row
 * first (its id is the idempotence key, so a retried request never charges
 * twice), then asks the provider, marks the booking pending and schedules the
 * hold's expiry.
 */
@Injectable()
export class PaymentCheckoutService {
  private readonly logger = new Logger(PaymentCheckoutService.name);

  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly targets: PaymentTargetRepository,
    @InjectQueue(PAYMENT_TRANSACTION_QUEUE)
    private readonly queue: Queue<PaymentTransactionIdJobData, void, string>,
  ) {}

  async create(
    input: CheckoutInput,
  ): Promise<
    Result<
      CheckoutPayment,
      | ValidationError
      | PaymentProviderAuthError
      | PaymentProviderRejectedError
      | InfrastructureError
    >
  > {
    const created = PaymentTransaction.create({
      id: uuidv7(),
      businessId: input.provider.businessId,
      providerId: input.provider.id,
      target: input.target,
      bookingRef: input.bookingRef,
      contact: input.contact,
      providerName: 'yookassa',
      amount: input.amount,
      currency: 'RUB',
      kind: input.kind,
      capture: input.settings.captureMode === 'immediate',
      holdsSlot: input.holdsSlot,
      testMode: input.provider.testMode,
      holdExpiresAt: input.settings.holdExpiresAt(),
      createdBy: input.createdBy,
    });
    if (!created.ok) return err(created.error);
    const payment = created.value;

    const saved = await this.payments.save(payment);
    if (!saved.ok) return err(saved.error);

    const description = `${input.title}, ${input.bookingRef}`;
    const remote = await this.paymentProviders
      .get(input.credentials.name)
      .createPayment(input.credentials, {
        idempotenceKey: payment.idempotenceKey,
        amount: { value: payment.amount, currency: payment.currency },
        capture: payment.capture,
        description,
        metadata: {
          businessId: payment.businessId,
          transactionId: payment.id,
          bookingRef: payment.bookingRef,
        },
        receipt: buildReceipt(input.settings, {
          contact: input.contact,
          description: input.title,
          amount: payment.amount,
          currency: payment.currency,
          paymentMode: input.paymentMode,
        }),
      });

    if (!remote.ok) {
      await this.credentials.noteFailure(input.provider, remote.error);
      const failed = payment.cancel('create_failed', SYSTEM);
      if (failed.ok) await this.payments.update(failed.value);
      return err(remote.error);
    }

    const attached = payment
      .attachProviderPayment(remote.value.providerPaymentId, SYSTEM)
      .applyProviderState(remote.value.state, SYSTEM);
    const stored = attached.ok
      ? attached.value
      : payment.attachProviderPayment(remote.value.providerPaymentId, SYSTEM);
    const updated = await this.payments.update(stored);
    if (!updated.ok)
      return err<InfrastructureError>(
        updated.error.kind === 'infrastructure'
          ? updated.error
          : {
              kind: 'infrastructure',
              message: updated.error.message,
              timestamp: new Date(),
              cause: updated.error,
            },
      );

    const status = await this.targets.setPaymentStatus(
      stored.target,
      stored.bookingPaymentStatus,
    );
    if (!status.ok) return err(status.error);

    try {
      await this.queue.add(
        PAYMENT_TRANSACTION_JOBS.EXPIRE_HOLD,
        { transactionId: stored.id },
        {
          jobId: paymentTransactionJobIds.expireHold(stored.id),
          delay: Math.max(
            stored.holdExpiresAt.getTime() - Date.now() + EXPIRY_GRACE_MS,
            0,
          ),
        },
      );
    } catch (cause) {
      // reconciliation picks up pending payments past their hold
      this.logger.warn(
        `Failed to schedule the hold expiry of payment ${stored.id}: ${String(cause)}`,
      );
    }

    return ok({
      transaction: stored,
      confirmationToken: remote.value.confirmationToken,
    });
  }
}
