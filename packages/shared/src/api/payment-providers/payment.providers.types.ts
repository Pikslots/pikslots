// Mirrors @pikslots/domain's payment provider types.
export type PaymentProviderMode = 'api_key' | 'oauth';
export type PaymentProviderStatus = 'connected' | 'disconnected' | 'expired' | 'error';

/** Events to tick in YooKassa's HTTP notification settings (API-key mode). */
export const YOOKASSA_WEBHOOK_EVENTS = [
  'payment.succeeded',
  'payment.waiting_for_capture',
  'payment.canceled',
  'refund.succeeded',
] as const;

/** Where a business sets its webhook URL in YooKassa (API-key mode). */
export const YOOKASSA_WEBHOOK_SETTINGS_URL = 'https://yookassa.ru/my/http-notifications-settings';

/** The YooKassa checkout widget script, loaded only on the booking page's Pay step. */
export const YOOKASSA_WIDGET_SCRIPT_URL =
  'https://yookassa.ru/checkout-widget/v1/checkout-widget.js';

export interface PaymentProviderResponse {
  id: string;
  name: 'yookassa';
  mode: PaymentProviderMode;
  status: PaymentProviderStatus;
  /** The account at the provider, e.g. YooKassa's shopId. */
  accountId: string;
  /** "•••• 1a2b" in API-key mode. The key itself is never returned. */
  secretHint: string | null;
  /** When the credentials stop working, e.g. an OAuth token's expiry. */
  credentialsExpireAt: string | null;
  /** Null until the first webhook arrives: "Waiting for first webhook". */
  lastWebhookAt: string | null;
  testMode: boolean;
  lastError: string | null;
  createdAt: string;
}

export interface PaymentProviderSetupResponse {
  /** The business's connected provider, or null. */
  provider: PaymentProviderResponse | null;
  /** Whether "Connect YooKassa" (partner OAuth) is offered on this instance. */
  oauthAvailable: boolean;
  /** The URL to paste in YooKassa (API-key mode); null without a provider. */
  webhookUrl: string | null;
  webhookEvents: readonly string[];
}

export interface ConnectYooKassaApiKeyInput {
  shopId: string;
  secretKey: string;
}

export interface StartOAuthConnectResponse {
  authorizeUrl: string;
}
