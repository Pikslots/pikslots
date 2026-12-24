import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { err, ok } from '@pikslots/domain';
import type {
  CreatedProviderPayment,
  CreateProviderPaymentRequest,
  CreateProviderRefundRequest,
  PaymentCurrency,
  PaymentWebhookEvent,
  ProviderAccount,
  ProviderCredentials,
  ProviderError,
  ProviderPayment,
  ProviderRefund,
  Result,
} from '@pikslots/domain';
import type { Env } from 'src/shared/config/env';
import type {
  PaymentProviderService,
  ProviderOAuthGrant,
} from '../payment.provider.service';
import {
  authHeader,
  callYooKassa,
  type Fetch,
  rejected,
} from './yookassa.http';
import {
  toProviderPayment,
  toProviderRefund,
  toProviderState,
  toYooKassaAmount,
  toYooKassaReceipt,
  truncate,
} from './yookassa.mappers';
import type {
  YooKassaMe,
  YooKassaPayment,
  YooKassaRefund,
  YooKassaTokenResponse,
  YooKassaWebhook,
} from './yookassa.types';

/**
 * Every call to YooKassa: payments and refunds (API v3), and the partner
 * OAuth with the webhooks created per token. Both connection modes use the
 * same calls; only the Authorization header differs (Basic shopId:secretKey,
 * or Bearer OAuth token). OAuth needs YOOKASSA_OAUTH_CLIENT_ID and
 * YOOKASSA_OAUTH_CLIENT_SECRET.
 */
@Injectable()
export class YooKassaService implements PaymentProviderService {
  readonly name = 'yookassa' as const;

  private readonly apiUrl: string;
  private readonly oauthUrl: string;
  private readonly clientId: string | undefined;
  private readonly clientSecret: string | undefined;
  protected fetchFn: Fetch = (
    input: string | URL | Request,
    init?: RequestInit,
  ) => fetch(input, init);

  constructor(config: ConfigService<Env, true>) {
    this.apiUrl = config
      .get('YOOKASSA_API_URL', { infer: true })
      .replace(/\/+$/, '');
    this.oauthUrl = config
      .get('YOOKASSA_OAUTH_URL', { infer: true })
      .replace(/\/+$/, '');
    this.clientId = config.get('YOOKASSA_OAUTH_CLIENT_ID', { infer: true });
    this.clientSecret = config.get('YOOKASSA_OAUTH_CLIENT_SECRET', {
      infer: true,
    });
  }

  // ── Account, payments and refunds ──────────────────────────────────────────

  async verifyCredentials(
    credentials: ProviderCredentials,
  ): Promise<Result<ProviderAccount, ProviderError>> {
    // GET /me answers with the shop's id and test flag for both auth modes
    const me = await callYooKassa<YooKassaMe>(this.fetchFn, {
      method: 'GET',
      url: `${this.apiUrl}/me`,
      authorization: authHeader(credentials),
    });
    if (me.ok)
      return ok({
        accountId: String(me.value.account_id ?? credentials.accountId),
        testMode: Boolean(me.value.test),
      });
    if (me.error.kind !== 'payment_provider_rejected') return me;

    // Fallback if /me isn't available for this key: any authenticated list call
    const list = await callYooKassa<{ items: YooKassaPayment[] }>(
      this.fetchFn,
      {
        method: 'GET',
        url: `${this.apiUrl}/payments?limit=1`,
        authorization: authHeader(credentials),
      },
    );
    if (!list.ok) return list;
    return ok({
      accountId: credentials.accountId,
      testMode: list.value.items?.[0]?.test ?? false,
    });
  }

  async createPayment(
    credentials: ProviderCredentials,
    request: CreateProviderPaymentRequest,
  ): Promise<Result<CreatedProviderPayment, ProviderError>> {
    const created = await callYooKassa<YooKassaPayment>(this.fetchFn, {
      method: 'POST',
      url: `${this.apiUrl}/payments`,
      authorization: authHeader(credentials),
      idempotenceKey: request.idempotenceKey,
      body: {
        amount: toYooKassaAmount(request.amount),
        capture: request.capture,
        confirmation: { type: 'embedded' },
        description: truncate(request.description),
        metadata: request.metadata,
        ...(request.receipt && { receipt: toYooKassaReceipt(request.receipt) }),
      },
    });
    if (!created.ok) return created;

    const token = created.value.confirmation?.confirmation_token;
    if (!token)
      return err(
        rejected(
          'no_confirmation_token',
          'YooKassa did not return a token for the payment form',
        ),
      );
    return ok({
      providerPaymentId: created.value.id,
      confirmationToken: token,
      state: toProviderState(created.value),
    });
  }

  async getPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
  ): Promise<Result<ProviderPayment, ProviderError>> {
    const found = await callYooKassa<YooKassaPayment>(this.fetchFn, {
      method: 'GET',
      url: `${this.apiUrl}/payments/${encodeURIComponent(providerPaymentId)}`,
      authorization: authHeader(credentials),
    });
    return found.ok ? ok(toProviderPayment(found.value)) : found;
  }

  async capturePayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
    request: {
      idempotenceKey: string;
      amount: { value: string; currency: PaymentCurrency };
    },
  ): Promise<Result<ProviderPayment, ProviderError>> {
    const captured = await callYooKassa<YooKassaPayment>(this.fetchFn, {
      method: 'POST',
      url: `${this.apiUrl}/payments/${encodeURIComponent(providerPaymentId)}/capture`,
      authorization: authHeader(credentials),
      idempotenceKey: request.idempotenceKey,
      body: { amount: toYooKassaAmount(request.amount) },
    });
    return captured.ok ? ok(toProviderPayment(captured.value)) : captured;
  }

  async cancelPayment(
    credentials: ProviderCredentials,
    providerPaymentId: string,
    request: { idempotenceKey: string },
  ): Promise<Result<ProviderPayment, ProviderError>> {
    const canceled = await callYooKassa<YooKassaPayment>(this.fetchFn, {
      method: 'POST',
      url: `${this.apiUrl}/payments/${encodeURIComponent(providerPaymentId)}/cancel`,
      authorization: authHeader(credentials),
      idempotenceKey: request.idempotenceKey,
      body: {},
    });
    return canceled.ok ? ok(toProviderPayment(canceled.value)) : canceled;
  }

  async createRefund(
    credentials: ProviderCredentials,
    request: CreateProviderRefundRequest,
  ): Promise<Result<ProviderRefund, ProviderError>> {
    const created = await callYooKassa<YooKassaRefund>(this.fetchFn, {
      method: 'POST',
      url: `${this.apiUrl}/refunds`,
      authorization: authHeader(credentials),
      idempotenceKey: request.idempotenceKey,
      body: {
        payment_id: request.providerPaymentId,
        amount: toYooKassaAmount(request.amount),
        ...(request.description && {
          description: truncate(request.description, 250),
        }),
        ...(request.receipt && { receipt: toYooKassaReceipt(request.receipt) }),
      },
    });
    return created.ok ? ok(toProviderRefund(created.value)) : created;
  }

  async getRefund(
    credentials: ProviderCredentials,
    providerRefundId: string,
  ): Promise<Result<ProviderRefund, ProviderError>> {
    const found = await callYooKassa<YooKassaRefund>(this.fetchFn, {
      method: 'GET',
      url: `${this.apiUrl}/refunds/${encodeURIComponent(providerRefundId)}`,
      authorization: authHeader(credentials),
    });
    return found.ok ? ok(toProviderRefund(found.value)) : found;
  }

  // ── OAuth ──────────────────────────────────────────────────────────────────

  get oauthAvailable(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  /** The authorize URL. YooKassa apps have one fixed callback, so there is no redirect_uri. */
  authorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.clientId ?? '',
      response_type: 'code',
      state,
    });
    return `${this.oauthUrl}/authorize?${params.toString()}`;
  }

  private get basicAuth(): string {
    return `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64')}`;
  }

  /** Exchanges the code, which is only valid for 5 minutes. */
  async exchangeCode(
    code: string,
  ): Promise<Result<ProviderOAuthGrant, ProviderError>> {
    const token = await callYooKassa<YooKassaTokenResponse>(this.fetchFn, {
      method: 'POST',
      url: `${this.oauthUrl}/token`,
      authorization: this.basicAuth,
      form: { grant_type: 'authorization_code', code },
    });
    if (!token.ok) return token;

    const seconds = Number(token.value.expires_in);
    if (!token.value.access_token || !Number.isFinite(seconds) || seconds <= 0)
      return err(
        rejected('invalid_token_response', 'YooKassa returned no usable token'),
      );
    // YooKassa issues no refresh token: trust the lifetime it returns
    return ok({
      secrets: { mode: 'oauth', accessToken: token.value.access_token },
      expiresAt: new Date(Date.now() + seconds * 1000),
    });
  }

  /** Revokes an OAuth token. An API key can only be revoked in YooKassa's dashboard. */
  async revokeAccess(
    credentials: ProviderCredentials,
  ): Promise<Result<void, ProviderError>> {
    if (credentials.mode !== 'oauth') return ok(undefined);
    const revoked = await callYooKassa<unknown>(this.fetchFn, {
      method: 'POST',
      url: `${this.oauthUrl}/revoke_token`,
      authorization: this.basicAuth,
      form: { token: credentials.accessToken },
    });
    return revoked.ok ? ok(undefined) : revoked;
  }

  // ── Webhooks ───────────────────────────────────────────────────────────────

  /** One webhook per event. YooKassa only allows this with an OAuth token. */
  async createWebhooks(
    credentials: ProviderCredentials,
    request: {
      url: string;
      events: readonly PaymentWebhookEvent[];
      idempotencePrefix: string;
    },
  ): Promise<Result<string[], ProviderError>> {
    const ids: string[] = [];
    for (const event of request.events) {
      const created = await callYooKassa<YooKassaWebhook>(this.fetchFn, {
        method: 'POST',
        url: `${this.apiUrl}/webhooks`,
        authorization: authHeader(credentials),
        idempotenceKey: `${request.idempotencePrefix}-${event}`,
        body: { event, url: request.url },
      });
      if (!created.ok) return created;
      ids.push(created.value.id);
    }
    return ok(ids);
  }

  async deleteWebhook(
    credentials: ProviderCredentials,
    webhookId: string,
  ): Promise<Result<void, ProviderError>> {
    const deleted = await callYooKassa<unknown>(this.fetchFn, {
      method: 'DELETE',
      url: `${this.apiUrl}/webhooks/${encodeURIComponent(webhookId)}`,
      authorization: authHeader(credentials),
    });
    return deleted.ok ? ok(undefined) : deleted;
  }
}
