import type {
  CreatedProviderPayment,
  CreateProviderPaymentRequest,
  CreateProviderRefundRequest,
  PaymentCurrency,
  PaymentProviderName,
  PaymentProviderSecrets,
  PaymentWebhookEvent,
  ProviderAccount,
  ProviderCredentials,
  ProviderError,
  ProviderPayment,
  ProviderRefund,
  Result,
} from '@pikslots/domain';

/** What a provider's OAuth gives back for a business: its secrets and when they stop working. */
export interface ProviderOAuthGrant {
  /** E.g. YooKassa's access token; another provider's may hold a refresh token too. */
  secrets: PaymentProviderSecrets;
  /** Null when the grant doesn't expire. */
  expiresAt: Date | null;
}

/**
 * Every call Pikslots makes to a payment provider. Each provider is one class
 * implementing this (YooKassaService first), registered in
 * PaymentProviderRegistry; the modules pick it by the provider's name and only
 * ever see these Pikslots types, never the provider's own JSON.
 *
 * Every method returns a Result: payment_provider_auth when the provider
 * refuses the credentials, payment_provider_rejected for any other refusal,
 * and infrastructure when it can't be reached.
 */
export interface PaymentProviderService {
  readonly name: PaymentProviderName;

  // ── Account ────────────────────────────────────────────────────────────────

  /** A cheap authenticated call that says which account the credentials are for. */
  verifyCredentials(
    credentials: ProviderCredentials,
  ): Promise<Result<ProviderAccount, ProviderError>>;

  // ── Payments ───────────────────────────────────────────────────────────────

  createPayment(
    credentials: ProviderCredentials,
    request: CreateProviderPaymentRequest,
  ): Promise<Result<CreatedProviderPayment, ProviderError>>;

  getPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
  ): Promise<Result<ProviderPayment, ProviderError>>;

  capturePayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
    request: {
      idempotenceKey: string;
      amount: { value: string; currency: PaymentCurrency };
    },
  ): Promise<Result<ProviderPayment, ProviderError>>;

  cancelPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
    request: { idempotenceKey: string },
  ): Promise<Result<ProviderPayment, ProviderError>>;

  // ── Refunds ────────────────────────────────────────────────────────────────

  createRefund(
    credentials: ProviderCredentials,
    request: CreateProviderRefundRequest,
  ): Promise<Result<ProviderRefund, ProviderError>>;
  getRefund(
    credentials: ProviderCredentials,
    providerRefundId: string,
  ): Promise<Result<ProviderRefund, ProviderError>>;

  // ── OAuth (connecting a business through the provider's partner app) ────────

  /** False when this install has no OAuth app for the provider. */
  readonly oauthAvailable: boolean;
  /** Where to send the business owner to grant access. */
  authorizeUrl(state: string): string;
  /** Exchanges the code the provider sent back to the callback. */
  exchangeCode(
    code: string,
  ): Promise<Result<ProviderOAuthGrant, ProviderError>>;
  revokeAccess(
    credentials: ProviderCredentials,
  ): Promise<Result<void, ProviderError>>;

  // ── Webhooks created through the API (OAuth connections) ───────────────────

  /** One webhook per event. Returns their ids, kept in the provider's config. */
  createWebhooks(
    credentials: ProviderCredentials,
    request: {
      url: string;
      events: readonly PaymentWebhookEvent[];
      idempotencePrefix: string;
    },
  ): Promise<Result<string[], ProviderError>>;

  deleteWebhook(
    credentials: ProviderCredentials,
    webhookId: string,
  ): Promise<Result<void, ProviderError>>;
}
