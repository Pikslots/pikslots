import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, IPaymentProviderRepository, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  PaymentProvider,
  PaymentProviderNotFoundError,
  PaymentProviderRepository,
  ProviderCredentials,
  ProviderError,
  Result,
} from '@pikslots/domain';
import { EncryptionService } from '../../../shared/security/encryption/encryption.service';
import { openProviderSecrets } from '../mappers/payment.provider.details';
import { PaymentOwnerNotifier } from './payment.owner.notifier';

export const providerNotFound = (
  businessId: string,
): PaymentProviderNotFoundError => ({
  kind: 'payment_provider_not_found',
  businessId,
  message: 'No working YooKassa shop is connected for this business',
  timestamp: new Date(),
});

/**
 * Turns a stored provider into credentials for one call to it, and marks the
 * provider when it refuses them.
 */
@Injectable()
export class PaymentCredentialsService {
  private readonly logger = new Logger(PaymentCredentialsService.name);

  constructor(
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly encryption: EncryptionService,
    private readonly notifier: PaymentOwnerNotifier,
  ) {}

  /**
   * Credentials of any provider, including one that is no longer
   * `connected`: a payment made before a disconnect can still be read while
   * the credentials are kept. Fails when they have been removed.
   */
  credentialsFor(
    provider: PaymentProvider,
  ): Result<
    ProviderCredentials,
    PaymentProviderNotFoundError | InfrastructureError
  > {
    try {
      const encryptedSecrets = provider.encryptedSecrets;
      if (!encryptedSecrets) return err(providerNotFound(provider.businessId));
      const secrets = openProviderSecrets(this.encryption, {
        name: provider.name,
        mode: provider.mode,
        encryptedSecrets,
      });
      return ok({
        ...secrets,
        name: provider.name,
        accountId: provider.accountId,
      });
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Stored payment provider credentials could not be read',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async load(
    providerId: string,
  ): Promise<
    Result<
      { provider: PaymentProvider; credentials: ProviderCredentials },
      PaymentProviderNotFoundError | InfrastructureError
    >
  > {
    const found = await this.providers.findById(providerId);
    if (!found.ok) return err(found.error);
    if (!found.value)
      return err({
        ...providerNotFound(''),
        message: 'Payment provider not found',
      });
    const credentials = this.credentialsFor(found.value);
    if (!credentials.ok) return err(credentials.error);
    return ok({ provider: found.value, credentials: credentials.value });
  }

  /**
   * After any provider call: a 401/403 means the key was revoked or the token
   * ran out. The provider is marked and the business told, once.
   */
  async noteFailure(
    provider: PaymentProvider,
    error: ProviderError,
  ): Promise<void> {
    if (error.kind !== 'payment_provider_auth') return;
    if (provider.status !== 'connected') return;

    const status =
      provider.mode === 'oauth' && provider.isTokenExpired()
        ? 'expired'
        : 'error';
    const marked = provider.markFailed(status, error.message, 'system');
    const saved = await this.providers.update(marked);
    if (!saved.ok)
      this.logger.warn(
        `Failed to mark provider ${provider.id}: ${JSON.stringify(saved.error)}`,
      );

    await this.notifier.notifyOwner(provider.businessId, {
      heading:
        status === 'expired'
          ? 'YooKassa access has expired'
          : 'YooKassa refused your shop provider',
      intro:
        'Customers can’t pay online on your booking page until you reconnect your YooKassa shop in Settings → Payments.',
    });
  }
}
