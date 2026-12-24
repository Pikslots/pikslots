// Mirrors @pikslots/domain's payment settings types.
export type PaymentRequirement = 'none' | 'optional' | 'required';
export type PaymentAmountMode = 'full' | 'deposit';
export type DepositType = 'fixed' | 'percent';
export type CaptureMode = 'immediate' | 'on_completion';
export type PaymentKind = 'full' | 'deposit';

export const PAYMENT_SETTINGS_INPUT_LIMITS = {
  holdMinMinutes: 5,
  /** The longest the YooKassa checkout widget token lasts; also the default. */
  holdMaxMinutes: 60,
} as const;

export interface ReceiptSettingsInput {
  enabled: boolean;
  vatCode: number; // YooKassa vat_code 1–12
  taxSystemCode: number | null; // 1–6, or null to leave it out
  paymentSubject: 'service';
}

export interface PaymentSettingsInput {
  onlinePaymentsEnabled: boolean;
  paymentRequirement: PaymentRequirement;
  paymentAmount: PaymentAmountMode;
  depositType: DepositType;
  depositValue: string; // decimal text: "500.00" or "30"
  captureMode: CaptureMode;
  pendingPaymentTimeoutMins: number;
  receipts: ReceiptSettingsInput;
}

export interface PaymentSettingsResponse extends PaymentSettingsInput {
  updatedAt: string | null;
}

export interface GetPaymentSettingsResponse {
  settings: PaymentSettingsResponse;
  /** Online payments need the business currency to be RUB. */
  currency: string;
}

/** What the booking page needs to know before the customer books. */
export interface PublicPaymentOptionsResponse {
  enabled: boolean;
  requirement: PaymentRequirement;
  amountMode: PaymentAmountMode;
  depositType: DepositType;
  depositValue: string;
  currency: string;
  /** Receipts are on: the customer must give an email or a phone. */
  contactRequired: boolean;
  holdMinutes: number;
}
