import { PaymentProviderRegistry } from 'src/shared/payment-providers';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  err,
  IPaymentProviderRepository,
  IPaymentTransactionRepository,
  IPaymentSettingsRepository,
  IPaymentRefundRepository,
  ok,
  PaymentRefund,
} from '@pikslots/domain';
import type {
  CheckoutPayment,
  ExpirePaymentHoldUseCase,
  GetPublicPaymentStatusUseCase,
  HandlePaymentWebhookCommand,
  HandlePaymentWebhookUseCase,
  InfrastructureError,
  OnlinePaymentsUnavailableError,
  PaymentTransaction,
  PaymentProvider,
  PaymentProviderNotFoundError,
  PaymentProviderRepository,
  PaymentTransactionNotFoundError,
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
  PaymentTransactionRepository,
  PaymentSettings,
  PaymentSettingsRepository,
  PaymentTransactionStateError,
  ProviderCredentials,
  PaymentRefundRepository,
  Result,
  RetryBookingPaymentUseCase,
  StartBookingPaymentCommand,
  StartBookingPaymentUseCase,
  SyncPaymentUseCase,
  ValidationError,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import { PaymentTargetRepository } from '../repository/payment.target.repository';
import { PaymentCheckoutService } from '../services/payment.checkout.service';
import { PaymentCredentialsService } from 'src/modules/payment-providers/services/payment.credentials.service';
import { receiptContactMissing } from '../services/payment.receipt';
import {
  PaymentSyncService,
  paymentNotFound,
  SYSTEM,
} from '../services/payment.sync.service';
import { validation } from 'src/modules/payment-providers/usecases/payment.access';
import { paymentState } from './payment.transaction.helpers';

type ProviderFailure = PaymentProviderAuthError | PaymentProviderRejectedError;

const unavailable = (businessId: string): OnlinePaymentsUnavailableError => ({
  kind: 'online_payments_unavailable',
  businessId,
  message: 'This business is not taking online payments right now',
  timestamp: new Date(),
});

/** Settings and a usable connection, or null when the business doesn't take payments. */
async function loadPaymentSetup(
  businessId: string,
  settingsRepo: PaymentSettingsRepository,
  connectionRepo: PaymentProviderRepository,
  credentialsService: PaymentCredentialsService,
): Promise<
  Result<
    {
      settings: PaymentSettings;
      provider: PaymentProvider;
      credentials: ProviderCredentials;
    } | null,
    OnlinePaymentsUnavailableError | InfrastructureError
  >
> {
  const settings = await settingsRepo.findByBusiness(businessId);
  if (!settings.ok) return err(settings.error);
  if (!settings.value?.takesPayments) return ok(null);

  const provider = await connectionRepo.findActiveByBusiness(businessId);
  if (!provider.ok) return err(provider.error);
  if (!provider.value?.isUsable) return err(unavailable(businessId));

  const credentials = credentialsService.credentialsFor(provider.value);
  if (!credentials.ok) return err(unavailable(businessId));
  return ok({
    settings: settings.value,
    provider: provider.value,
    credentials: credentials.value,
  });
}

// ── Start a booking's payment ─────────────────────────────────────────────────

@Injectable()
export class StartBookingPaymentUseCaseImpl implements StartBookingPaymentUseCase {
  constructor(
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly credentials: PaymentCredentialsService,
    private readonly checkout: PaymentCheckoutService,
  ) {}

  async execute(
    command: StartBookingPaymentCommand,
  ): Promise<
    Result<
      CheckoutPayment | null,
      | OnlinePaymentsUnavailableError
      | ValidationError
      | ProviderFailure
      | InfrastructureError
    >
  > {
    const setup = await loadPaymentSetup(
      command.businessId,
      this.settings,
      this.providers,
      this.credentials,
    );
    if (!setup.ok) return err(setup.error);
    if (!setup.value) return ok(null);
    const { settings, provider, credentials } = setup.value;

    // the amount is worked out here, never taken from the client
    const quote = settings.quote(command.priceInMinorUnits);
    if (!quote) return ok(null);

    if (receiptContactMissing(settings, command.contact))
      return err(
        validation('Enter an email or a phone number for the payment receipt'),
      );

    return this.checkout.create({
      settings,
      provider,
      credentials,
      target: command.target,
      bookingRef: command.bookingRef,
      contact: command.contact,
      amount: quote.amount,
      kind: quote.kind,
      paymentMode: quote.receiptPaymentMode,
      holdsSlot: command.holdsSlot,
      title: command.description,
      createdBy: command.createdBy,
    });
  }
}

// ── Retry with a new payment ──────────────────────────────────────────────────

@Injectable()
export class RetryBookingPaymentUseCaseImpl implements RetryBookingPaymentUseCase {
  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly credentials: PaymentCredentialsService,
    private readonly checkout: PaymentCheckoutService,
    private readonly sync: PaymentSyncService,
    private readonly targets: PaymentTargetRepository,
  ) {}

  async execute(command: {
    transactionId: string;
  }): Promise<
    Result<
      CheckoutPayment,
      | PaymentTransactionNotFoundError
      | PaymentTransactionStateError
      | OnlinePaymentsUnavailableError
      | ValidationError
      | ProviderFailure
      | InfrastructureError
    >
  > {
    const found = await this.payments.findById(command.transactionId);
    if (!found.ok) return err(found.error);
    if (!found.value) return err(paymentNotFound(command.transactionId));
    let old = found.value;

    // only the booking's newest payment can be retried
    const latest = await this.payments.findLatestForTarget(old.target);
    if (!latest.ok) return err(latest.error);
    if (latest.value && latest.value.id !== old.id)
      return err(
        paymentState(old.status, 'A newer payment exists for this booking'),
      );

    // the customer may have paid just now: ask the provider first
    if (old.status === 'pending') {
      const synced = await this.sync.sync(old.id);
      if (synced.ok) old = synced.value;
    }
    if (old.isPaid)
      return err(paymentState(old.status, 'This booking is already paid'));

    const exists = await this.targets.exists(old.target);
    if (!exists.ok) return err(exists.error);
    if (!exists.value)
      return err(
        paymentState(
          old.status,
          'This booking was released because it wasn’t paid in time',
        ),
      );

    const setup = await loadPaymentSetup(
      old.businessId,
      this.settings,
      this.providers,
      this.credentials,
    );
    if (!setup.ok) return err(setup.error);
    if (!setup.value) return err(unavailable(old.businessId));

    // The old payment is set aside without releasing the booking: if it is
    // paid after all, the sync service refunds it.
    if (old.status === 'pending') {
      const replaced = old.cancel('replaced', SYSTEM);
      if (replaced.ok) {
        const saved = await this.payments.updateIfUnchanged(
          replaced.value,
          old.updatedAt,
        );
        if (!saved.ok) return err(saved.error);
        if (!saved.value)
          return err(
            paymentState(old.status, 'The payment changed: please try again'),
          );
      }
    }

    const title = await this.targets.title(old.target);
    if (!title.ok) return err(title.error);

    return this.checkout.create({
      ...setup.value,
      target: old.target,
      bookingRef: old.bookingRef,
      contact: old.contact,
      // the amount agreed when booking, even if prices changed since
      amount: old.amount,
      kind: old.kind,
      paymentMode: old.kind === 'deposit' ? 'full_prepayment' : 'full_payment',
      holdsSlot: old.holdsSlot,
      title: title.value ?? `Booking ${old.bookingRef}`,
      createdBy: old.createdBy,
    });
  }
}

// ── Status for the booking page ───────────────────────────────────────────────

@Injectable()
export class GetPublicPaymentStatusUseCaseImpl implements GetPublicPaymentStatusUseCase {
  private readonly logger = new Logger(GetPublicPaymentStatusUseCaseImpl.name);

  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    private readonly sync: PaymentSyncService,
  ) {}

  async execute(command: {
    transactionId: string;
  }): Promise<
    Result<
      PaymentTransaction,
      PaymentTransactionNotFoundError | InfrastructureError
    >
  > {
    const found = await this.payments.findById(command.transactionId);
    if (!found.ok) return err(found.error);
    if (!found.value) return err(paymentNotFound(command.transactionId));
    if (found.value.status !== 'pending') return ok(found.value);

    // the widget's "success" is UI only: the status comes from YooKassa
    const synced = await this.sync.sync(found.value.id);
    if (synced.ok) return ok(synced.value);
    this.logger.warn(
      `Failed to sync payment ${found.value.id}: ${JSON.stringify(synced.error)}`,
    );
    return ok(found.value);
  }
}

// ── Sync, webhooks, hold expiry ───────────────────────────────────────────────

@Injectable()
export class SyncPaymentUseCaseImpl implements SyncPaymentUseCase {
  constructor(private readonly sync: PaymentSyncService) {}

  async execute(command: { transactionId: string }) {
    const result = await this.sync.sync(command.transactionId);
    if (!result.ok && result.error.kind === 'payment_provider_not_found')
      return err<PaymentTransactionNotFoundError>(
        paymentNotFound(command.transactionId),
      );
    return result as Result<
      PaymentTransaction,
      PaymentTransactionNotFoundError | ProviderFailure | InfrastructureError
    >;
  }
}

@Injectable()
export class HandlePaymentWebhookUseCaseImpl implements HandlePaymentWebhookUseCase {
  private readonly logger = new Logger(HandlePaymentWebhookUseCaseImpl.name);

  constructor(
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @Inject(IPaymentRefundRepository)
    private readonly refunds: PaymentRefundRepository,
    private readonly paymentProviders: PaymentProviderRegistry,
    private readonly credentials: PaymentCredentialsService,
    private readonly sync: PaymentSyncService,
  ) {}

  async execute(
    command: HandlePaymentWebhookCommand,
  ): Promise<
    Result<
      void,
      PaymentProviderNotFoundError | ProviderFailure | InfrastructureError
    >
  > {
    const loaded = await this.credentials.load(command.providerId);
    if (!loaded.ok) {
      // a disconnected shop's notifications are dropped
      if (loaded.error.kind === 'payment_provider_not_found')
        return ok(undefined);
      return err(loaded.error);
    }
    const { provider } = loaded.value;

    const recorded = await this.providers.update(provider.recordWebhook());
    if (!recorded.ok)
      this.logger.warn(
        `Failed to record the webhook time of provider ${provider.id}`,
      );

    if (command.event === 'refund.succeeded')
      return this.handleRefund(command, loaded.value);

    const payment = await this.payments.findByProviderPaymentId(
      command.objectId,
    );
    if (!payment.ok) return err(payment.error);
    // not ours (e.g. paid in the shop by other means), or another shop's
    if (!payment.value || payment.value.providerId !== provider.id)
      return ok(undefined);

    const fetched = await this.paymentProviders
      .get(loaded.value.credentials.name)
      .getPayment(loaded.value.credentials, command.objectId);
    if (!fetched.ok) {
      await this.credentials.noteFailure(provider, fetched.error);
      return err(fetched.error);
    }
    const applied = await this.sync.apply(
      payment.value,
      fetched.value,
      loaded.value,
    );
    if (!applied.ok && applied.error.kind !== 'payment_transaction_not_found')
      return err(applied.error);
    return ok(undefined);
  }

  /** Re-fetches the refund, records it (also one made in YooKassa's dashboard), and re-syncs its payment. */
  private async handleRefund(
    command: HandlePaymentWebhookCommand,
    access: { provider: PaymentProvider; credentials: ProviderCredentials },
  ): Promise<
    Result<
      void,
      PaymentProviderNotFoundError | ProviderFailure | InfrastructureError
    >
  > {
    const remote = await this.paymentProviders
      .get(access.credentials.name)
      .getRefund(access.credentials, command.objectId);
    if (!remote.ok) {
      await this.credentials.noteFailure(access.provider, remote.error);
      return err(remote.error);
    }

    const payment = await this.payments.findByProviderPaymentId(
      remote.value.providerPaymentId,
    );
    if (!payment.ok) return err(payment.error);
    if (!payment.value || payment.value.providerId !== access.provider.id)
      return ok(undefined);

    const known = await this.refunds.findByProviderRefundId(
      remote.value.providerRefundId,
    );
    if (!known.ok) return err(known.error);
    const state = {
      providerRefundId: remote.value.providerRefundId,
      status: remote.value.status,
    };
    if (known.value) {
      const updated = known.value.applyProviderState(state, SYSTEM);
      if (updated !== known.value) {
        const saved = await this.refunds.update(updated);
        if (!saved.ok) return err(saved.error);
      }
    } else {
      const created = PaymentRefund.create({
        id: uuidv7(),
        transactionId: payment.value.id,
        businessId: payment.value.businessId,
        amount: remote.value.amount,
        currency: payment.value.currency,
        reason: 'Refunded in YooKassa',
        createdBy: SYSTEM,
      });
      if (created.ok) {
        const saved = await this.refunds.save(
          created.value.applyProviderState(state, SYSTEM),
        );
        if (!saved.ok) return err(saved.error);
      }
    }

    // the payment's refunded amount comes from the provider
    const synced = await this.sync.sync(payment.value.id);
    if (!synced.ok && synced.error.kind === 'infrastructure')
      return err(synced.error);
    return ok(undefined);
  }
}

@Injectable()
export class ExpirePaymentHoldUseCaseImpl implements ExpirePaymentHoldUseCase {
  private readonly logger = new Logger(ExpirePaymentHoldUseCaseImpl.name);

  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    private readonly sync: PaymentSyncService,
  ) {}

  async execute(command: {
    transactionId: string;
  }): Promise<
    Result<
      PaymentTransaction,
      PaymentTransactionNotFoundError | InfrastructureError
    >
  > {
    for (let attempt = 0; attempt < 3; attempt++) {
      const found = await this.payments.findById(command.transactionId);
      if (!found.ok) return err(found.error);
      if (!found.value) return err(paymentNotFound(command.transactionId));
      let payment = found.value;
      if (payment.status !== 'pending') return ok(payment);

      // the customer may have paid at the last moment
      const synced = await this.sync.sync(payment.id);
      if (synced.ok) payment = synced.value;
      else if (synced.error.kind === 'infrastructure')
        // YooKassa unreachable: retry later rather than free a slot that may be paid
        return err(synced.error);
      else
        this.logger.warn(
          `Payment ${payment.id} could not be checked before its hold ran out: ${JSON.stringify(synced.error)}`,
        );

      if (payment.status !== 'pending' || !payment.isHoldExpired())
        return ok(payment);

      // YooKassa can't cancel a payment that hasn't been paid: it expires on
      // its own. If the customer pays it anyway, the sync service refunds it.
      const canceled = await this.sync.cancelLocally(payment, 'hold_expired');
      if (!canceled.ok) return err(canceled.error);
      if (canceled.value) return ok(canceled.value);
    }
    return err<InfrastructureError>({
      kind: 'infrastructure',
      message: 'The payment kept changing while its hold was expiring',
      timestamp: new Date(),
      cause: command.transactionId,
    });
  }
}
