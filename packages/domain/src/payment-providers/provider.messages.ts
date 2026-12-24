/**
 * What goes to and comes back from a payment provider, in Pikslots' own terms.
 * The API's provider services (src/shared/payment-providers) translate these
 * to and from each provider's API, so the entities never see a provider's JSON.
 */
import type { InfrastructureError } from '../shared';
import type { PaymentProviderAuthError, PaymentProviderRejectedError } from './errors';
import type {
  PaymentCurrency,
  PaymentProviderName,
  PaymentProviderSecrets,
  PaymentStatus,
  ReceiptPaymentMode,
  ReceiptPaymentSubject,
  ReceiptTaxSystemCode,
  ReceiptVatCode,
  RefundStatus,
} from './types';

/** What the provider says about a payment, after re-fetching it. */
export interface ProviderPaymentState {
  status: PaymentStatus;
  paid: boolean;
  amount: string;
  cancellationReason: string | null;
  paymentMethod: string | null;
  paymentMethodTitle: string | null;
  captureExpiresAt: Date | null;
  capturedAt: Date | null;
  commission: string | null;
  refundedAmount: string;
  testMode: boolean;
}

/** Decrypted credentials for one call. Never stored or logged. */
export type ProviderCredentials = PaymentProviderSecrets & {
  /** Which provider they are for: picks the service that makes the call. */
  name: PaymentProviderName;
  /** The account at the provider, e.g. YooKassa's shopId. Empty before it is known. */
  accountId: string;
};

/** A 54-FZ receipt sent with a payment or a refund. */
export interface ProviderReceipt {
  customer: { email?: string; phone?: string };
  taxSystemCode: ReceiptTaxSystemCode | null;
  items: {
    description: string; // 128 characters max
    quantity: '1.00';
    amount: { value: string; currency: PaymentCurrency };
    vatCode: ReceiptVatCode;
    paymentSubject: ReceiptPaymentSubject;
    paymentMode: ReceiptPaymentMode;
  }[];
}

export interface CreateProviderPaymentRequest {
  idempotenceKey: string;
  amount: { value: string; currency: PaymentCurrency };
  capture: boolean;
  description: string;
  metadata: { businessId: string; transactionId: string; bookingRef: string };
  receipt: ProviderReceipt | null;
}

export interface CreatedProviderPayment {
  providerPaymentId: string;
  /** For the checkout widget. Returned to the booking page once, never stored. */
  confirmationToken: string;
  state: ProviderPaymentState;
}

export interface ProviderPayment {
  providerPaymentId: string;
  /** The ids we sent, to check the payment belongs to this business. */
  metadata: Record<string, string>;
  state: ProviderPaymentState;
}

export interface CreateProviderRefundRequest {
  idempotenceKey: string;
  providerPaymentId: string;
  amount: { value: string; currency: PaymentCurrency };
  description: string;
  receipt: ProviderReceipt | null;
}

export interface ProviderRefund {
  providerRefundId: string;
  providerPaymentId: string;
  status: RefundStatus;
  amount: string;
}

export interface ProviderAccount {
  accountId: string;
  testMode: boolean;
}

export type ProviderError =
  | PaymentProviderAuthError
  | PaymentProviderRejectedError
  | InfrastructureError;
