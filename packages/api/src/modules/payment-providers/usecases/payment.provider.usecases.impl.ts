import { randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  err,
  IPaymentProviderRepository,
  IPaymentSettingsRepository,
  ok,
  PAYMENT_WEBHOOK_EVENTS,
  PaymentProvider,
} from '@pikslots/domain';
import type {
  CompleteOAuthConnectCommand,
  CompleteOAuthConnectUseCase,
  ConnectWithApiKeyCommand,
  ConnectWithApiKeyUseCase,
  DisconnectPaymentProviderUseCase,
  GetPaymentProviderSetupUseCase,
  InfrastructureError,
  PaymentOAuthError,
  PaymentProviderAuthError,
  PaymentProviderExistsError,
  PaymentProviderNotFoundError,
  PaymentProviderRejectedError,
  PaymentProviderRepository,
  PaymentProviderSetup,
  PaymentSettingsRepository,
  ProviderCredentials,
  Result,
  StartOAuthConnectUseCase,
  UnauthorizedError,
} from '@pikslots/domain';
import type { Cacheable } from 'cacheable';
import { v7 as uuidv7 } from 'uuid';
import { CACHE } from '../../../shared/cache/cache.tokens';
import type { Env } from '../../../shared/config/env';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { sealProviderSecrets } from '../mappers/payment.provider.details';
import { EncryptionService } from '../../../shared/security/encryption/encryption.service';
import {
  PaymentCredentialsService,
  providerNotFound,
} from '../services/payment.credentials.service';
import { webhookUrl } from '../services/payment.provider.urls';
import { PaymentProviderRegistry } from '../../../shared/payment-providers';
import { CANNOT_MANAGE_PAYMENTS, canManagePayments } from './payment.access';

const oauthError = (
  reason: PaymentOAuthError['reason'],
  message: string,
): PaymentOAuthError => ({
  kind: 'payment_oauth',
  reason,
  message,
  timestamp: new Date(),
});

const encryptionMissing = (): InfrastructureError => ({
  kind: 'infrastructure',
  message: 'ENCRYPTION_KEY is not set: online payments are off',
  timestamp: new Date(),
  cause: 'ENCRYPTION_KEY missing',
});

/** The OAuth `state`: random, single use, tied to the business and user. */
const OAUTH_STATE_TTL = '10m';
const oauthStateKey = (state: string) => `payment-oauth-state:${state}`;
interface OAuthStateValue {
  businessId: string;
  userId: string;
}

// ── Get the provider setup ────────────────────────────────────────────────────

@Injectable()
export class GetPaymentProviderSetupUseCaseImpl implements GetPaymentProviderSetupUseCase {
  constructor(
    private readonly paymentProviders: PaymentProviderRegistry,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly securityContext: SecurityContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(command: {
    businessId: string;
  }): Promise<
    Result<PaymentProviderSetup, UnauthorizedError | InfrastructureError>
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const provider = await this.providers.findActiveByBusiness(
      command.businessId,
    );
    if (!provider.ok) return err(provider.error);

    return ok({
      provider: provider.value,
      oauthAvailable: this.paymentProviders.get('yookassa').oauthAvailable,
      webhookUrl: provider.value
        ? webhookUrl(
            this.config.get('BACKEND_PUBLIC_URL', { infer: true }),
            provider.value.id,
          )
        : null,
    });
  }
}

// ── Connect with an API key ───────────────────────────────────────────────────

@Injectable()
export class ConnectWithApiKeyUseCaseImpl implements ConnectWithApiKeyUseCase {
  constructor(
    private readonly paymentProviders: PaymentProviderRegistry,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly encryption: EncryptionService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: ConnectWithApiKeyCommand,
  ): Promise<
    Result<
      PaymentProvider,
      | PaymentProviderExistsError
      | PaymentProviderAuthError
      | PaymentProviderRejectedError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());
    if (!this.encryption.isConfigured) return err(encryptionMissing());

    const existing = await this.providers.findActiveByBusiness(
      command.businessId,
    );
    if (!existing.ok) return err(existing.error);
    if (existing.value)
      return err<PaymentProviderExistsError>({
        kind: 'payment_provider_exists',
        businessId: command.businessId,
        message:
          'This business already has a YooKassa shop connected. Disconnect it first.',
        timestamp: new Date(),
      });

    const shopId = command.shopId.trim();
    const secretKey = command.secretKey.trim();

    // checked before anything is saved: bad credentials are never stored
    const verified = await this.paymentProviders
      .get('yookassa')
      .verifyCredentials({
        name: 'yookassa',
        mode: 'api_key',
        accountId: shopId,
        secretKey,
      });
    if (!verified.ok) {
      if (verified.error.kind === 'payment_provider_auth')
        return err<PaymentProviderAuthError>({
          ...verified.error,
          message: 'YooKassa refused this shopId and secret key',
        });
      return err(verified.error);
    }

    const provider = PaymentProvider.connectWithApiKey({
      id: uuidv7(),
      businessId: command.businessId,
      accountId: shopId,
      encryptedSecrets: sealProviderSecrets(this.encryption, {
        mode: 'api_key',
        secretKey,
      }),
      secretHint: PaymentProvider.last4(secretKey),
      testMode: verified.value.testMode,
      createdBy: this.securityContext.userId,
    });
    const saved = await this.providers.save(provider);
    if (!saved.ok) return err(saved.error);
    return ok(provider);
  }
}

// ── Partner OAuth ─────────────────────────────────────────────────────────────

@Injectable()
export class StartOAuthConnectUseCaseImpl implements StartOAuthConnectUseCase {
  constructor(
    private readonly paymentProviders: PaymentProviderRegistry,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(CACHE) private readonly cache: Cacheable,
    private readonly encryption: EncryptionService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    businessId: string;
  }): Promise<
    Result<
      { authorizeUrl: string },
      | PaymentOAuthError
      | PaymentProviderExistsError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());
    if (!this.paymentProviders.get('yookassa').oauthAvailable)
      return err(
        oauthError(
          'not_configured',
          'Connecting with YooKassa OAuth is not set up on this server',
        ),
      );
    if (!this.encryption.isConfigured) return err(encryptionMissing());

    const existing = await this.providers.findActiveByBusiness(
      command.businessId,
    );
    if (!existing.ok) return err(existing.error);
    if (existing.value)
      return err<PaymentProviderExistsError>({
        kind: 'payment_provider_exists',
        businessId: command.businessId,
        message:
          'This business already has a YooKassa shop connected. Disconnect it first.',
        timestamp: new Date(),
      });

    const state = randomBytes(32).toString('base64url');
    try {
      await this.cache.set<OAuthStateValue>(
        oauthStateKey(state),
        { businessId: command.businessId, userId: this.securityContext.userId },
        OAUTH_STATE_TTL,
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to start connecting YooKassa',
        timestamp: new Date(),
        cause,
      });
    }
    return ok({
      authorizeUrl: this.paymentProviders.get('yookassa').authorizeUrl(state),
    });
  }
}

@Injectable()
export class CompleteOAuthConnectUseCaseImpl implements CompleteOAuthConnectUseCase {
  private readonly logger = new Logger(CompleteOAuthConnectUseCaseImpl.name);

  constructor(
    private readonly paymentProviders: PaymentProviderRegistry,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(CACHE) private readonly cache: Cacheable,
    private readonly encryption: EncryptionService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute(
    command: CompleteOAuthConnectCommand,
  ): Promise<
    Result<
      PaymentProvider,
      | PaymentOAuthError
      | PaymentProviderExistsError
      | PaymentProviderAuthError
      | PaymentProviderRejectedError
      | InfrastructureError
    >
  > {
    if (!this.paymentProviders.get('yookassa').oauthAvailable)
      return err(oauthError('not_configured', 'OAuth is not set up'));
    if (!command.state)
      return err(oauthError('invalid_state', 'The OAuth state is missing'));

    // single use: taken out of the cache whatever happens next
    const key = oauthStateKey(command.state);
    let stored: OAuthStateValue | undefined;
    try {
      stored = await this.cache.get<OAuthStateValue>(key);
      await this.cache.delete(key);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to read the OAuth state',
        timestamp: new Date(),
        cause,
      });
    }
    if (!stored)
      return err(
        oauthError('invalid_state', 'The OAuth state is unknown or expired'),
      );
    if (command.error || !command.code)
      return err(
        oauthError(
          'exchange_failed',
          command.error ?? 'YooKassa returned no authorization code',
        ),
      );

    const yookassa = this.paymentProviders.get('yookassa');
    const grant = await yookassa.exchangeCode(command.code);
    if (!grant.ok) {
      this.logger.warn(
        `OAuth code exchange failed: ${JSON.stringify(grant.error)}`,
      );
      return err(
        oauthError('exchange_failed', 'YooKassa refused the authorization'),
      );
    }

    // the token says which shop it is for
    const account = await yookassa.verifyCredentials({
      ...grant.value.secrets,
      name: yookassa.name,
      accountId: '',
    });
    if (!account.ok) return err(account.error);
    const credentials: ProviderCredentials = {
      ...grant.value.secrets,
      name: yookassa.name,
      accountId: account.value.accountId,
    };

    const provider = PaymentProvider.connectWithOAuth({
      id: uuidv7(),
      businessId: stored.businessId,
      accountId: account.value.accountId,
      encryptedSecrets: sealProviderSecrets(
        this.encryption,
        grant.value.secrets,
      ),
      credentialsExpireAt: grant.value.expiresAt,
      testMode: account.value.testMode,
      createdBy: stored.userId,
    });
    const saved = await this.providers.save(provider);
    if (!saved.ok) {
      await yookassa.revokeAccess(credentials);
      return err(saved.error);
    }

    const webhooks = await yookassa.createWebhooks(credentials, {
      url: webhookUrl(
        this.config.get('BACKEND_PUBLIC_URL', { infer: true }),
        provider.id,
      ),
      events: PAYMENT_WEBHOOK_EVENTS,
      idempotencePrefix: provider.id,
    });
    if (!webhooks.ok) {
      // payments still work: reconciliation re-fetches them without webhooks
      this.logger.warn(
        `Failed to create YooKassa webhooks for provider ${provider.id}: ${JSON.stringify(webhooks.error)}`,
      );
      const noted = provider.withProblem(
        `Webhooks could not be created: ${webhooks.error.message}`,
        stored.userId,
      );
      await this.providers.update(noted);
      return ok(noted);
    }

    const withWebhooks = provider.withWebhooks(webhooks.value, stored.userId);
    const updated = await this.providers.update(withWebhooks);
    if (!updated.ok) return err(updated.error);
    return ok(withWebhooks);
  }
}

// ── Disconnect ────────────────────────────────────────────────────────────────

@Injectable()
export class DisconnectPaymentProviderUseCaseImpl implements DisconnectPaymentProviderUseCase {
  private readonly logger = new Logger(
    DisconnectPaymentProviderUseCaseImpl.name,
  );

  constructor(
    private readonly paymentProviders: PaymentProviderRegistry,
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    @Inject(IPaymentSettingsRepository)
    private readonly settings: PaymentSettingsRepository,
    private readonly credentials: PaymentCredentialsService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(command: {
    businessId: string;
  }): Promise<
    Result<
      void,
      PaymentProviderNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    if (!canManagePayments(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_PAYMENTS());

    const found = await this.providers.findActiveByBusiness(command.businessId);
    if (!found.ok) return err(found.error);
    const provider = found.value;
    if (!provider) return err(providerNotFound(command.businessId));

    // best effort at the provider: the provider is removed here anyway
    const credentials = this.credentials.credentialsFor(provider);
    if (credentials.ok) {
      const service = this.paymentProviders.get(provider.name);
      for (const id of provider.webhookIds) {
        const deleted = await service.deleteWebhook(credentials.value, id);
        if (!deleted.ok)
          this.logger.warn(
            `Failed to delete webhook ${id}: ${JSON.stringify(deleted.error)}`,
          );
      }
      const revoked = await service.revokeAccess(credentials.value);
      if (!revoked.ok)
        this.logger.warn(
          `Failed to revoke the access of provider ${provider.id}: ${JSON.stringify(revoked.error)}`,
        );
    } else {
      this.logger.warn(
        `Could not read the credentials of provider ${provider.id} to clean up: ${credentials.error.message}`,
      );
    }

    const userId = this.securityContext.userId;
    const updated = await this.providers.update(provider.disconnect(userId));
    if (!updated.ok) return err(updated.error);

    // no provider, no online payments
    const settings = await this.settings.findByBusiness(command.businessId);
    if (settings.ok && settings.value?.onlinePaymentsEnabled) {
      const off = await this.settings.upsert(settings.value.disable(userId));
      if (!off.ok) return err(off.error);
    }
    return ok(undefined);
  }
}
