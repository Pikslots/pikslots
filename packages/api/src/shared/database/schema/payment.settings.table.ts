import { Insertable, Selectable } from 'kysely';
import type {
  CaptureMode,
  DepositType,
  PaymentAmountMode,
  PaymentRequirement,
} from '@pikslots/domain';

export interface PaymentSettingsTable {
  business_id: string; // primary key, fk → businesses.id
  online_payments_enabled: boolean;
  payment_requirement: PaymentRequirement;
  payment_amount: PaymentAmountMode;
  deposit_type: DepositType;
  deposit_value: string;
  capture_mode: CaptureMode;
  pending_payment_timeout_mins: number;
  receipts_enabled: boolean;
  vat_code: number;
  tax_system_code: number | null;
  payment_subject: string;
  updated_at: Date;
  updated_by: string;
}

export type PaymentSettingsTableSelect = Selectable<PaymentSettingsTable>;
export type PaymentSettingsTableInsert = Insertable<PaymentSettingsTable>;
