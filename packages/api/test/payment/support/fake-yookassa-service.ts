import {
  addAmounts,
  compareAmounts,
  err,
  ok,
  subtractAmounts,
} from '@pikslots/domain';
import type {
  CreateProviderPaymentRequest,
  CreateProviderRefundRequest,
  CreatedProviderPayment,
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
  ProviderAccount,
  ProviderCredentials,
  ProviderPayment,
  ProviderPaymentState,
  ProviderRefund,
  Result,
} from '@pikslots/domain';
import type {
  PaymentProviderService,
  ProviderOAuthGrant,
} from '../../../src/shared/payment-providers';

export const GOOD_SECRET = 'test_fake_secret_key_0001';

interface StoredPayment {
  id: string;
  shopId: string;
  request: CreateProviderPaymentRequest;
  state: ProviderPaymentState;
}

const authError = (): PaymentProviderAuthError => ({
  kind: 'payment_provider_auth',
  message: 'Invalid credentials',
  timestamp: new Date(),
});

const rejected = (
  code: string,
  message: string,
): PaymentProviderRejectedError => ({
  kind: 'payment_provider_rejected',
  code,
  message,
  timestamp: new Date(),
});

/**
 * YooKassa as the e2e suite needs it: in memory, idempotent by key, and
 * driven by the test ("the customer paid") instead of a real widget.
 */
export class FakeYooKassaService implements PaymentProviderService {
  readonly name = 'yookassa' as const;
  /** No OAuth app in the e2e suite. */
  readonly oauthAvailable = false;
  readonly payments = new Map<string, StoredPayment>();
  readonly refunds = new Map<string, ProviderRefund>();
  private readonly byKey = new Map<string, string>();
  private counter = 0;
  /** Set to make the next createPayment fail. */
  failNextCreate: PaymentProviderRejectedError | null = null;

  private allowed(credentials: ProviderCredentials): boolean {
    return credentials.mode === 'api_key'
      ? credentials.secretKey === GOOD_SECRET
      : credentials.accessToken.length > 0;
  }

  private snapshot(payment: StoredPayment): ProviderPayment {
    return {
      providerPaymentId: payment.id,
      metadata: { ...payment.request.metadata },
      state: { ...payment.state },
    };
  }

  private nextId(prefix: string) {
    this.counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.counter}`;
  }

  // ── test controls ───────────────────────────────────────────────────────

  /** The customer paid in the widget. */
  pay(providerPaymentId: string): void {
    const payment = this.payments.get(providerPaymentId)!;
    const capture = payment.request.capture;
    payment.state = {
      ...payment.state,
      status: capture ? 'succeeded' : 'waiting_for_capture',
      paid: true,
      paymentMethod: 'bank_card',
      paymentMethodTitle: 'Bank card *4477',
      capturedAt: capture ? new Date() : null,
      captureExpiresAt: capture ? null : new Date(Date.now() + 7 * 86_400_000),
      commission: capture ? '35.00' : null,
    };
  }

  forPayment(transactionId: string): StoredPayment | undefined {
    return [...this.payments.values()].find(
      (payment) => payment.request.metadata.transactionId === transactionId,
    );
  }

  refundsOf(providerPaymentId: string): ProviderRefund[] {
    return [...this.refunds.values()].filter(
      (refund) => refund.providerPaymentId === providerPaymentId,
    );
  }

  // ── PaymentProvider ─────────────────────────────────────────────────────

  verifyCredentials(
    credentials: ProviderCredentials,
  ): Promise<Result<ProviderAccount, PaymentProviderAuthError>> {
    return Promise.resolve(
      this.allowed(credentials)
        ? ok({ accountId: credentials.accountId, testMode: true })
        : err(authError()),
    );
  }

  createPayment(
    credentials: ProviderCredentials,
    request: CreateProviderPaymentRequest,
  ): Promise<
    Result<
      CreatedProviderPayment,
      PaymentProviderAuthError | PaymentProviderRejectedError
    >
  > {
    if (!this.allowed(credentials)) return Promise.resolve(err(authError()));
    if (this.failNextCreate) {
      const failure = this.failNextCreate;
      this.failNextCreate = null;
      return Promise.resolve(err(failure));
    }
    const existing = this.byKey.get(request.idempotenceKey);
    const id = existing ?? this.nextId('pay');
    if (!existing) {
      this.byKey.set(request.idempotenceKey, id);
      this.payments.set(id, {
        id,
        shopId: credentials.accountId,
        request,
        state: {
          status: 'pending',
          paid: false,
          amount: request.amount.value,
          cancellationReason: null,
          paymentMethod: null,
          paymentMethodTitle: null,
          captureExpiresAt: null,
          capturedAt: null,
          commission: null,
          refundedAmount: '0.00',
          testMode: true,
        },
      });
    }
    const payment = this.payments.get(id)!;
    return Promise.resolve(
      ok({
        providerPaymentId: id,
        confirmationToken: `ct-${id}`,
        state: { ...payment.state },
      }),
    );
  }

  getPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
  ): Promise<
    Result<
      ProviderPayment,
      PaymentProviderAuthError | PaymentProviderRejectedError
    >
  > {
    if (!this.allowed(credentials)) return Promise.resolve(err(authError()));
    const payment = this.payments.get(providerPaymentId);
    if (!payment || payment.shopId !== credentials.accountId)
      return Promise.resolve(err(rejected('not_found', 'Payment not found')));
    return Promise.resolve(ok(this.snapshot(payment)));
  }

  capturePayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
  ): Promise<
    Result<
      ProviderPayment,
      PaymentProviderAuthError | PaymentProviderRejectedError
    >
  > {
    const payment = this.payments.get(providerPaymentId);
    if (!payment)
      return Promise.resolve(err(rejected('not_found', 'Payment not found')));
    if (payment.state.status === 'waiting_for_capture')
      payment.state = {
        ...payment.state,
        status: 'succeeded',
        capturedAt: new Date(),
        commission: '35.00',
      };
    return this.getPayment(credentials, providerPaymentId);
  }

  cancelPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
  ): Promise<
    Result<
      ProviderPayment,
      PaymentProviderAuthError | PaymentProviderRejectedError
    >
  > {
    const payment = this.payments.get(providerPaymentId);
    if (!payment)
      return Promise.resolve(err(rejected('not_found', 'Payment not found')));
    if (payment.state.status === 'pending')
      return Promise.resolve(
        err(
          rejected('invalid_request', 'A pending payment cannot be cancelled'),
        ),
      );
    if (payment.state.status === 'waiting_for_capture')
      payment.state = {
        ...payment.state,
        status: 'canceled',
        cancellationReason: 'canceled_by_merchant',
      };
    return this.getPayment(credentials, providerPaymentId);
  }

  createRefund(
    credentials: ProviderCredentials,
    request: CreateProviderRefundRequest,
  ): Promise<
    Result<
      ProviderRefund,
      PaymentProviderAuthError | PaymentProviderRejectedError
    >
  > {
    if (!this.allowed(credentials)) return Promise.resolve(err(authError()));
    const known = this.byKey.get(request.idempotenceKey);
    if (known) return Promise.resolve(ok(this.refunds.get(known)!));

    const payment = this.payments.get(request.providerPaymentId);
    if (!payment || payment.state.status !== 'succeeded')
      return Promise.resolve(
        err(rejected('invalid_request', 'Payment not refundable')),
      );
    const left = subtractAmounts(
      payment.state.amount,
      payment.state.refundedAmount,
    );
    if (compareAmounts(request.amount.value, left) > 0)
      return Promise.resolve(
        err(rejected('invalid_request', 'Refund exceeds the payment')),
      );

    const id = this.nextId('ref');
    const refund: ProviderRefund = {
      providerRefundId: id,
      providerPaymentId: payment.id,
      status: 'succeeded',
      amount: request.amount.value,
    };
    this.byKey.set(request.idempotenceKey, id);
    this.refunds.set(id, refund);
    payment.state = {
      ...payment.state,
      refundedAmount: addAmounts(
        payment.state.refundedAmount,
        request.amount.value,
      ),
    };
    return Promise.resolve(ok(refund));
  }

  getRefund(
    _credentials: ProviderCredentials,
    providerRefundId: string,
  ): Promise<Result<ProviderRefund, PaymentProviderRejectedError>> {
    const refund = this.refunds.get(providerRefundId);
    return Promise.resolve(
      refund ? ok(refund) : err(rejected('not_found', 'Refund not found')),
    );
  }

  // ── OAuth and webhooks: the suite has no OAuth app ─────────────────────────

  authorizeUrl(state: string): string {
    return `https://oauth.invalid/authorize?state=${state}`;
  }

  exchangeCode(): Promise<
    Result<ProviderOAuthGrant, PaymentProviderRejectedError>
  > {
    return Promise.resolve(err(rejected('not_configured', 'No OAuth app')));
  }

  revokeAccess(): Promise<Result<void, never>> {
    return Promise.resolve(ok(undefined));
  }

  createWebhooks(): Promise<Result<string[], never>> {
    return Promise.resolve(ok([]));
  }

  deleteWebhook(): Promise<Result<void, never>> {
    return Promise.resolve(ok(undefined));
  }
}
