// ── Providers ─────────────────────────────────────────────────────────────────

/** Payment providers a business can connect. YooKassa is the first. */
export type PaymentProviderName = 'yookassa';

export const PAYMENT_PROVIDERS: readonly PaymentProviderName[] = ['yookassa'];

/**
 * How the business's shop is connected:
 * - `api_key`: the business pasted its shopId and secret key; webhooks are set up by hand
 * - `oauth`: the business approved the platform's partner app; webhooks are created for it
 */
export type PaymentProviderMode = 'api_key' | 'oauth';

/**
 * - `connected`: credentials work
 * - `disconnected`: the business removed the provider; its transactions stay readable
 * - `expired`: the OAuth token ran out
 * - `error`: the provider refused the credentials (e.g. the key was revoked)
 */
export type PaymentProviderStatus = 'connected' | 'disconnected' | 'expired' | 'error';

/** Provider events Pikslots listens to. */
export type PaymentWebhookEvent =
  | 'payment.succeeded'
  | 'payment.waiting_for_capture'
  | 'payment.canceled'
  | 'refund.succeeded';

export const PAYMENT_WEBHOOK_EVENTS: readonly PaymentWebhookEvent[] = [
  'payment.succeeded',
  'payment.waiting_for_capture',
  'payment.canceled',
  'refund.succeeded',
];

// ── What a provider reports ───────────────────────────────────────────────────

/**
 * Mirrors YooKassa's payment statuses:
 * - `pending`: created, the customer hasn't paid yet
 * - `waiting_for_capture`: paid and authorized, waiting for the business to capture (two-step)
 * - `succeeded`: the money is taken
 * - `canceled`: declined, expired, or cancelled
 */
export type PaymentStatus = 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled';

export const PAYMENT_STATUSES: readonly PaymentStatus[] = [
  'pending',
  'waiting_for_capture',
  'succeeded',
  'canceled',
];

export type RefundStatus = 'pending' | 'succeeded' | 'canceled';

/** Currencies a provider takes. YooKassa takes roubles only. */
export type PaymentCurrency = 'RUB';

// ── Receipts (54-FZ) ──────────────────────────────────────────────────────────

/** YooKassa receipt VAT codes (1 = no VAT … 6 = 20/120). */
export type ReceiptVatCode = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** YooKassa tax system codes (1 = general … 6 = patent). */
export type ReceiptTaxSystemCode = 1 | 2 | 3 | 4 | 5 | 6;

export type ReceiptPaymentSubject = 'service';

export type ReceiptPaymentMode = 'full_payment' | 'full_prepayment';

// ── Per-provider details ──────────────────────────────────────────────────────
//
// What one provider needs and another doesn't is kept in the provider row's
// `details` JSON: a non-secret `config`, and the `secrets` encrypted as one
// string. Adding a provider adds an entry to each map below.

/** YooKassa's secrets: the shop's secret key, or the partner OAuth token. */
export type YooKassaProviderSecrets =
  | { mode: Extract<PaymentProviderMode, 'api_key'>; secretKey: string }
  | { mode: Extract<PaymentProviderMode, 'oauth'>; accessToken: string };

/** YooKassa's non-secret settings. */
export interface YooKassaProviderConfig {
  /** OAuth mode: the webhooks created for the token, one per event. */
  readonly webhookIds: readonly string[];
}

export interface PaymentProviderSecretsByName {
  yookassa: YooKassaProviderSecrets;
}

export interface PaymentProviderConfigByName {
  yookassa: YooKassaProviderConfig;
}

/** Decrypted secrets of a provider. Never stored in the clear, never logged. */
export type PaymentProviderSecrets<N extends PaymentProviderName = PaymentProviderName> =
  PaymentProviderSecretsByName[N];

export type PaymentProviderConfig<N extends PaymentProviderName = PaymentProviderName> =
  PaymentProviderConfigByName[N];

/** The config of a provider that has just been connected. */
export const EMPTY_PROVIDER_CONFIG: { [N in PaymentProviderName]: PaymentProviderConfig<N> } = {
  yookassa: { webhookIds: [] },
};
