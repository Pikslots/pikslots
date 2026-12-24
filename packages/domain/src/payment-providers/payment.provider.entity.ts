import { EMPTY_PROVIDER_CONFIG } from './types';
import type {
  PaymentProviderConfig,
  PaymentProviderMode,
  PaymentProviderName,
  PaymentProviderStatus,
} from './types';

/**
 * A business's connected payment provider. What every provider has is a
 * field here; what differs per provider is in `config` (not secret) and
 * `encryptedSecrets`. The domain never sees the secrets in the clear: the API
 * encrypts them as one JSON string and decrypts them only to call the
 * provider.
 */
export interface PaymentProviderProps {
  readonly id: string;
  readonly businessId: string;
  readonly name: PaymentProviderName;
  readonly mode: PaymentProviderMode;
  readonly status: PaymentProviderStatus;
  /** The account at the provider, e.g. YooKassa's shopId. */
  readonly accountId: string;
  /** The last 4 characters of the secret key, the only part ever shown. */
  readonly secretHint: string | null;
  /** The provider's secrets (PaymentProviderSecrets) as one encrypted string. Null once disconnected. */
  readonly encryptedSecrets: string | null;
  /** When the credentials stop working, e.g. an OAuth token's expiry. Null when they don't expire. */
  readonly credentialsExpireAt: Date | null;
  /** The provider's own non-secret settings. */
  readonly config: PaymentProviderConfig;
  readonly lastWebhookAt: Date | null;
  readonly testMode: boolean;
  /** Days-before-expiry notices already sent (30, 7), so each is sent once. */
  readonly expiryNoticesSent: readonly number[];
  readonly lastError: string | null;

  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

interface ConnectInput {
  id: string;
  businessId: string;
  accountId: string;
  /** The PaymentProviderSecrets, already encrypted. */
  encryptedSecrets: string;
  testMode: boolean;
  createdBy: string;
}

export interface ConnectWithApiKeyInput extends ConnectInput {
  secretHint: string;
}

export interface ConnectWithOAuthInput extends ConnectInput {
  /** Null when the provider's grant doesn't expire. */
  credentialsExpireAt: Date | null;
}

/** Days before an OAuth token runs out when the business owner is told. */
export const TOKEN_EXPIRY_NOTICE_DAYS: readonly number[] = [30, 7];

export class PaymentProvider {
  private readonly props: PaymentProviderProps;

  private constructor(props: PaymentProviderProps) {
    this.props = props;
  }

  private static base(input: ConnectInput, mode: PaymentProviderMode): PaymentProviderProps {
    const now = new Date();
    return {
      id: input.id,
      businessId: input.businessId,
      name: 'yookassa',
      mode,
      status: 'connected',
      accountId: input.accountId.trim(),
      secretHint: null,
      encryptedSecrets: input.encryptedSecrets,
      credentialsExpireAt: null,
      config: EMPTY_PROVIDER_CONFIG.yookassa,
      lastWebhookAt: null,
      testMode: input.testMode,
      expiryNoticesSent: [],
      lastError: null,
      createdAt: now,
      createdBy: input.createdBy,
      updatedAt: now,
      updatedBy: input.createdBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    };
  }

  static connectWithApiKey(input: ConnectWithApiKeyInput): PaymentProvider {
    return new PaymentProvider({
      ...PaymentProvider.base(input, 'api_key'),
      secretHint: input.secretHint,
    });
  }

  static connectWithOAuth(input: ConnectWithOAuthInput): PaymentProvider {
    return new PaymentProvider({
      ...PaymentProvider.base(input, 'oauth'),
      credentialsExpireAt: input.credentialsExpireAt,
    });
  }

  static reconstitute(props: PaymentProviderProps): PaymentProvider {
    return new PaymentProvider(props);
  }

  // ── Business rules ──────────────────────────────────────────────────────────

  /** Last 4 characters of a secret, the only part ever shown. */
  static last4(secret: string): string {
    return secret.trim().slice(-4);
  }

  get isUsable(): boolean {
    return this.props.status === 'connected' && !this.props.isDeleted;
  }

  /** Whole days until the credentials run out; null when they don't expire. */
  daysUntilExpiry(now: Date = new Date()): number | null {
    if (!this.props.credentialsExpireAt) return null;
    return Math.floor((this.props.credentialsExpireAt.getTime() - now.getTime()) / 86_400_000);
  }

  /**
   * The expiry notice due now, if one hasn't been sent: 30 days before, then
   * 7 days before. Null when none is due.
   */
  dueExpiryNotice(now: Date = new Date()): number | null {
    const days = this.daysUntilExpiry(now);
    if (days === null || days < 0 || this.props.status !== 'connected') return null;
    const due = [...TOKEN_EXPIRY_NOTICE_DAYS]
      .sort((a, b) => a - b)
      .find((notice) => days <= notice && !this.props.expiryNoticesSent.includes(notice));
    return due ?? null;
  }

  isTokenExpired(now: Date = new Date()): boolean {
    return (
      this.props.credentialsExpireAt !== null &&
      this.props.credentialsExpireAt.getTime() <= now.getTime()
    );
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  private with(changes: Partial<PaymentProviderProps>, updatedBy: string): PaymentProvider {
    return new PaymentProvider({
      ...this.props,
      ...changes,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /** YooKassa OAuth: the webhooks created for the token. */
  withWebhooks(webhookIds: readonly string[], updatedBy: string): PaymentProvider {
    return this.with({ config: { ...this.props.config, webhookIds: [...webhookIds] } }, updatedBy);
  }

  recordWebhook(at: Date = new Date()): PaymentProvider {
    return new PaymentProvider({ ...this.props, lastWebhookAt: at });
  }

  recordExpiryNotice(days: number): PaymentProvider {
    if (this.props.expiryNoticesSent.includes(days)) return this;
    return new PaymentProvider({
      ...this.props,
      expiryNoticesSent: [...this.props.expiryNoticesSent, days],
    });
  }

  /** The provider refused the credentials. */
  markFailed(
    status: Extract<PaymentProviderStatus, 'expired' | 'error'>,
    message: string,
    updatedBy: string,
  ): PaymentProvider {
    if (this.props.status === status && this.props.lastError === message) return this;
    return this.with({ status, lastError: message }, updatedBy);
  }

  /** Records a problem that doesn't stop payments, e.g. webhooks that couldn't be created. */
  withProblem(message: string | null, updatedBy: string): PaymentProvider {
    if (this.props.lastError === message) return this;
    return this.with({ lastError: message }, updatedBy);
  }

  /** Removes the secrets and the provider's settings. The row stays so its transactions stay readable. */
  disconnect(updatedBy: string): PaymentProvider {
    const now = new Date();
    return new PaymentProvider({
      ...this.props,
      status: 'disconnected',
      encryptedSecrets: null,
      config: EMPTY_PROVIDER_CONFIG[this.props.name],
      updatedAt: now,
      updatedBy,
      deletedAt: now,
      deletedBy: updatedBy,
      isDeleted: true,
    });
  }

  // ── Fields ──────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }
  toProps(): PaymentProviderProps {
    return this.props;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get name(): PaymentProviderName {
    return this.props.name;
  }
  get mode(): PaymentProviderMode {
    return this.props.mode;
  }
  get status(): PaymentProviderStatus {
    return this.props.status;
  }
  get accountId(): string {
    return this.props.accountId;
  }
  get secretHint(): string | null {
    return this.props.secretHint;
  }
  get encryptedSecrets(): string | null {
    return this.props.encryptedSecrets;
  }
  get credentialsExpireAt(): Date | null {
    return this.props.credentialsExpireAt;
  }
  get config(): PaymentProviderConfig {
    return this.props.config;
  }
  /** YooKassa OAuth: the webhooks created for the token. */
  get webhookIds(): readonly string[] {
    return this.props.config.webhookIds;
  }
  get lastWebhookAt(): Date | null {
    return this.props.lastWebhookAt;
  }
  get testMode(): boolean {
    return this.props.testMode;
  }
  get expiryNoticesSent(): readonly number[] {
    return this.props.expiryNoticesSent;
  }
  get lastError(): string | null {
    return this.props.lastError;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get deletedBy(): string | null {
    return this.props.deletedBy;
  }
  get isDeleted(): boolean {
    return this.props.isDeleted;
  }
}
