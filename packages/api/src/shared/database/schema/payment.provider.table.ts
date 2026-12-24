import { ColumnType, Insertable, Selectable, Updateable } from 'kysely';
import type {
  PaymentProviderMode,
  PaymentProviderStatus,
} from '@pikslots/domain';
import type { AuditFields } from './audit.table';

/**
 * What differs per provider. `config` is the provider's non-secret settings;
 * `secrets` is its PaymentProviderSecrets JSON, encrypted as one string.
 */
export interface PaymentProviderDetailsColumn {
  v: 1;
  config: unknown;
  secrets: string | null;
}

/** jsonb read as T, written as a JSON string (pg writes plain arrays as Postgres arrays). */
type JsonColumn<T> = ColumnType<T, string | undefined, string>;

export interface PaymentProviderTable extends AuditFields {
  id: string; // uuid primary key
  business_id: string; // fk → businesses.id; one live provider per business
  name: 'yookassa';
  mode: PaymentProviderMode;
  status: PaymentProviderStatus;
  account_id: string; // e.g. YooKassa's shopId
  secret_hint: string | null; // the secret key's last 4 characters
  credentials_expire_at: Date | null; // e.g. an OAuth token's expiry
  details: JsonColumn<PaymentProviderDetailsColumn>;
  last_webhook_at: Date | null;
  test_mode: boolean;
  expiry_notices_sent: JsonColumn<number[]>;
  last_error: string | null;
}

export type PaymentProviderTableSelect = Selectable<PaymentProviderTable>;
export type PaymentProviderTableInsert = Insertable<PaymentProviderTable>;
export type PaymentProviderTableUpdate = Updateable<PaymentProviderTable>;
