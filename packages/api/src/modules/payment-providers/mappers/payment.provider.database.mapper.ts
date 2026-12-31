import { PaymentProvider } from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import type {
  PaymentProviderDetailsColumn,
  PaymentProviderTableInsert,
  PaymentProviderTableSelect,
} from '../../../shared/database/schema/payment.provider.table';
import { readProviderConfig } from './payment.provider.details';

/** pg returns jsonb already parsed; tolerate a string too. */
function jsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** The `details` column: pg returns jsonb already parsed; tolerate a string too. */
function readDetails(value: unknown): PaymentProviderDetailsColumn {
  const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as { v?: unknown }).v !== 1
  )
    throw new Error('Unexpected payment provider details');
  const { config, secrets } = parsed as { config?: unknown; secrets?: unknown };
  if (secrets !== null && typeof secrets !== 'string')
    throw new Error('Unexpected payment provider secrets');
  return { v: 1, config, secrets };
}

export const PaymentProviderMapper = {
  toDomain(row: PaymentProviderTableSelect): PaymentProvider {
    const details = readDetails(row.details);
    return PaymentProvider.reconstitute({
      id: row.id,
      businessId: row.business_id,
      name: row.name,
      mode: row.mode,
      status: row.status,
      accountId: row.account_id,
      secretHint: row.secret_hint,
      encryptedSecrets: details.secrets,
      credentialsExpireAt: row.credentials_expire_at,
      config: readProviderConfig(row.name, details.config),
      lastWebhookAt: row.last_webhook_at,
      testMode: row.test_mode,
      expiryNoticesSent: jsonArray<number>(row.expiry_notices_sent),
      lastError: row.last_error,
      ...persistenceAuditToDomain(row),
    });
  },

  toPersistence(provider: PaymentProvider): PaymentProviderTableInsert {
    const details: PaymentProviderDetailsColumn = {
      v: 1,
      config: provider.config,
      secrets: provider.encryptedSecrets,
    };
    return {
      id: provider.id,
      business_id: provider.businessId,
      name: provider.name,
      mode: provider.mode,
      status: provider.status,
      account_id: provider.accountId,
      secret_hint: provider.secretHint,
      credentials_expire_at: provider.credentialsExpireAt,
      details: JSON.stringify(details),
      last_webhook_at: provider.lastWebhookAt,
      test_mode: provider.testMode,
      expiry_notices_sent: JSON.stringify(provider.expiryNoticesSent),
      last_error: provider.lastError,
      ...domainAuditToPersistence(provider),
    };
  },
};
