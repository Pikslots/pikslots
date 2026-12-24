import { PaymentProviderRegistry } from 'src/shared/payment-providers';
import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IPaymentTransactionRepository,
  IPaymentSettingsRepository,
  IPaymentRefundRepository,
  ok,
  PaymentSettings,
  PaymentRefund,
} from '@pikslots/domain';
import type {
  BusinessPaymentTransactionsResult,
  CancelPaymentUseCase,
  CapturePaymentUseCase,
  FindBusinessPaymentTransactionsCommand,
  FindBusinessPaymentTransactionsUseCase,
  FindTargetPaymentTransactionUseCase,
  InfrastructureError,
  PaymentTransaction,
  PaymentProvider,
  PaymentProviderNotFoundError,
  PaymentTransactionNotFoundError,
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
  PaymentTransactionRepository,
  PaymentSettingsRepository,
  PaymentTransactionStateError,
  PaymentTarget,
  PaymentTransactionWithRefunds,
  ProviderCredentials,
  RefundPaymentCommand,
  RefundPaymentUseCase,
  PaymentRefundRepository,
  Result,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PAYMENT_TRANSACTION_INPUT_LIMITS } from '@pikslots/shared';
import { v7 as uuidv7 } from 'uuid';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { PaymentCredentialsService } from 'src/modules/payment-providers/services/payment.credentials.service';
import { buildReceipt } from '../services/payment.receipt';
import {
  PaymentSyncService,
  paymentNotFound,
} from '../services/payment.sync.service';
import { PaymentTargetRepository } from '../repository/payment.target.repository';
import {
  CANNOT_MANAGE_PAYMENTS,
  canManagePayments,
} from 'src/modules/payment-providers/usecases/payment.access';
import { pageLimit, paymentState } from './payment.transaction.helpers';

type ManageError =
  | PaymentTransactionNotFoundError
  | PaymentTransactionStateError
  | PaymentProviderNotFoundError
  | PaymentProviderAuthError
  | PaymentProviderRejectedError
  | UnauthorizedError
  | InfrastructureError;

/** Loads a payment the caller may manage, with its provider's credentials. */
async function loadManaged(
  transactionId: string,
  payments: PaymentTransactionRepository,
  credentials: PaymentCredentialsService,
  securityContext: SecurityContext,
): Promise<
  Result<
    {
      payment: PaymentTransaction;
      provider: PaymentProvider;
      credentials: ProviderCredentials;
    },
    ManageError
  >
> {
  const found = await payments.findById(transactionId);
  if (!found.ok) return err(found.error);
  // only Business Owners and Admins of its business (and the Platform Owner)
  if (
    !found.value ||
    !canManagePayments(securityContext, found.value.businessId)
  )
    return found.value
      ? err(CANNOT_MANAGE_PAYMENTS())
      : err(paymentNotFound(transactionId));
  if (!found.value.providerPaymentId)
    return err(
      paymentState(found.value.status, 'YooKassa never accepted this payment'),
    );

  const loaded = await credentials.load(found.value.providerId);
  if (!loaded.ok) return err(loaded.error);
  return ok({ payment: found.value, ...loaded.value });
}

async function withRefunds(
  refunds: PaymentRefundRepository,
  payment: PaymentTransaction,
): Promise<Result<PaymentTransactionWithRefunds, InfrastructureError>> {
  const found = await refunds.findByPayments([payment.id]);
  if (!found.ok) return err(found.error);
  return ok({ transaction: payment, refunds: found.value });
}

// ── Transactions ──────────────────────────────────────────────────────────────

@Injectable()
export class FindBusinessPaymentTransactionsUseCaseImpl implements FindBusinessPaymentTransactionsUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentRefundRepository)
    private readonly refunds: PaymentRefundRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: FindBusinessPaymentTransactionsCommand,
  ): Promise<
    Result<
      BusinessPaymentTransactionsResult,
      UnauthorizedError | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const page = await this.payments.findPage({
      businessId: command.businessId,
      status: command.status,
      from: command.from,
      to: command.to,
      cursor: command.cursor,
      limit: pageLimit(
        command.limit,
        PAYMENT_TRANSACTION_INPUT_LIMITS.pageSize,
        PAYMENT_TRANSACTION_INPUT_LIMITS.maxPageSize,
      ),
    });
    if (!page.ok) return err(page.error);

    // one query for the refunds of the whole page
    const refunds = await this.refunds.findByPayments(
      page.value.transactions.map((transaction) => transaction.id),
    );
    if (!refunds.ok) return err(refunds.error);
    const byPayment = new Map<string, PaymentRefund[]>();
    for (const refund of refunds.value)
      byPayment.set(refund.transactionId, [
        ...(byPayment.get(refund.transactionId) ?? []),
        refund,
      ]);

    return ok({
      transactions: page.value.transactions.map((transaction) => ({
        transaction,
        refunds: byPayment.get(transaction.id) ?? [],
      })),
      nextCursor: page.value.nextCursor,
    });
  }
}

@Injectable()
export class FindTargetPaymentTransactionUseCaseImpl implements FindTargetPaymentTransactionUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentRefundRepository)
    private readonly refunds: PaymentRefundRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    businessId: string;
    target: PaymentTarget;
  }): Promise<
    Result<
      PaymentTransactionWithRefunds | null,
      UnauthorizedError | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const found = await this.payments.findLatestForTarget(command.target);
    if (!found.ok) return err(found.error);
    if (!found.value || found.value.businessId !== command.businessId)
      return ok(null);
    return withRefunds(this.refunds, found.value);
  }
}

// ── Capture and cancel (two-step payments) ────────────────────────────────────

@Injectable()
export class CapturePaymentUseCaseImpl implements CapturePaymentUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly sync: PaymentSyncService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    transactionId: string;
  }): Promise<Result<PaymentTransaction, ManageError>> {
    const loaded = await loadManaged(
      command.transactionId,
      this.payments,
      this.credentials,
      this.securityContext,
    );
    if (!loaded.ok) return err(loaded.error);
    const { payment, provider, credentials } = loaded.value;
    if (payment.status !== 'waiting_for_capture')
      return err(
        paymentState(
          payment.status,
          'Only a payment waiting for capture can be captured',
        ),
      );

    const captured = await this.paymentProviders
      .get(credentials.name)
      .capturePayment(credentials, payment.providerPaymentId!, {
        idempotenceKey: `${payment.id}-capture`,
        amount: { value: payment.amount, currency: payment.currency },
      });
    if (!captured.ok) {
      await this.credentials.noteFailure(provider, captured.error);
      return err(captured.error);
    }
    const applied = await this.sync.apply(payment, captured.value, {
      provider,
      credentials,
    });
    return applied.ok ? ok(applied.value) : err(applied.error);
  }
}

@Injectable()
export class CancelPaymentUseCaseImpl implements CancelPaymentUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly sync: PaymentSyncService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    transactionId: string;
  }): Promise<Result<PaymentTransaction, ManageError>> {
    const loaded = await loadManaged(
      command.transactionId,
      this.payments,
      this.credentials,
      this.securityContext,
    );
    if (!loaded.ok) return err(loaded.error);
    const { payment, provider, credentials } = loaded.value;
    if (payment.status !== 'waiting_for_capture')
      return err(
        paymentState(
          payment.status,
          'Only a payment waiting for capture can be cancelled. Refund a paid one instead.',
        ),
      );

    const canceled = await this.paymentProviders
      .get(credentials.name)
      .cancelPayment(credentials, payment.providerPaymentId!, {
        idempotenceKey: `${payment.id}-cancel`,
      });
    if (!canceled.ok) {
      await this.credentials.noteFailure(provider, canceled.error);
      return err(canceled.error);
    }
    const applied = await this.sync.apply(payment, canceled.value, {
      provider,
      credentials,
    });
    return applied.ok ? ok(applied.value) : err(applied.error);
  }
}

// ── Refunds ───────────────────────────────────────────────────────────────────

@Injectable()
export class RefundPaymentUseCaseImpl implements RefundPaymentUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentRefundRepository)
    private readonly refunds: PaymentRefundRepository,
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly sync: PaymentSyncService,
    private readonly targets: PaymentTargetRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: RefundPaymentCommand,
  ): Promise<
    Result<PaymentTransactionWithRefunds, ManageError | ValidationError>
  > {
    const loaded = await loadManaged(
      command.transactionId,
      this.payments,
      this.credentials,
      this.securityContext,
    );
    if (!loaded.ok) return err(loaded.error);
    const { payment, provider, credentials } = loaded.value;

    const amount = command.amount?.trim() || payment.refundableAmount;
    const problem = payment.validateRefund(amount);
    if (problem) return err(problem);

    const created = PaymentRefund.create({
      id: uuidv7(),
      transactionId: payment.id,
      businessId: payment.businessId,
      amount,
      currency: payment.currency,
      reason: command.reason,
      createdBy: this.securityContext.userId,
    });
    if (!created.ok) return err(created.error);
    const refund = created.value;
    const saved = await this.refunds.save(refund);
    if (!saved.ok) return err(saved.error);

    const settings = await this.settings.findByBusiness(payment.businessId);
    if (!settings.ok) return err(settings.error);
    const title = await this.targets.title(payment.target);

    const remote = await this.paymentProviders
      .get(credentials.name)
      .createRefund(credentials, {
        idempotenceKey: refund.idempotenceKey,
        providerPaymentId: payment.providerPaymentId!,
        amount: { value: refund.amount, currency: refund.currency },
        description: refund.reason,
        receipt: buildReceipt(
          settings.value ?? PaymentSettings.defaults(payment.businessId),
          {
            contact: payment.contact,
            description:
              (title.ok && title.value) || `Booking ${payment.bookingRef}`,
            amount: refund.amount,
            currency: refund.currency,
            paymentMode:
              payment.kind === 'deposit' ? 'full_prepayment' : 'full_payment',
          },
        ),
      });
    if (!remote.ok) {
      await this.credentials.noteFailure(provider, remote.error);
      await this.refunds.update(refund.fail(this.securityContext.userId));
      return err(remote.error);
    }

    const stored = refund.applyProviderState(
      {
        providerRefundId: remote.value.providerRefundId,
        status: remote.value.status,
      },
      this.securityContext.userId,
    );
    const updated = await this.refunds.update(stored);
    if (!updated.ok) return err(updated.error);

    // the refunded total and the booking's status come from YooKassa
    const synced = await this.sync.sync(payment.id);
    const latest = synced.ok ? synced.value : payment;
    return withRefunds(this.refunds, latest);
  }
}
