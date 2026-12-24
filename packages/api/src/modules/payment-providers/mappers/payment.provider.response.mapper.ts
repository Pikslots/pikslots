import type { PaymentProvider } from '@pikslots/domain';
import type { PaymentProviderResponse } from '@pikslots/shared';

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export const PaymentProviderResponseMapper = {
  /** Never the secret key or the token: the last 4 characters only. */
  provider(provider: PaymentProvider): PaymentProviderResponse {
    return {
      id: provider.id,
      name: provider.name,
      mode: provider.mode,
      status: provider.status,
      accountId: provider.accountId,
      secretHint: provider.secretHint ? `•••• ${provider.secretHint}` : null,
      credentialsExpireAt: iso(provider.credentialsExpireAt),
      lastWebhookAt: iso(provider.lastWebhookAt),
      testMode: provider.testMode,
      lastError: provider.lastError,
      createdAt: provider.createdAt.toISOString(),
    };
  },
};
