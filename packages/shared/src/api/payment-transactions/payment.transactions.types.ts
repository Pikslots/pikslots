import type { PaymentKind } from '../payment-settings/payment.settings.types';

// Mirrors @pikslots/domain's payment transaction types.
export type PaymentStatus = 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled';
export type BookingPaymentStatus =
  | 'pending'
  | 'authorized'
  | 'paid'
  | 'partially_refunded'
  | 'refunded'
  | 'failed';
export type RefundStatus = 'pending' | 'succeeded' | 'canceled';

export const PAYMENT_TRANSACTION_INPUT_LIMITS = {
  refundReasonMaxLength: 250,
  pageSize: 20,
  maxPageSize: 100,
} as const;

export interface PaymentRefundResponse {
  id: string;
  providerRefundId: string | null;
  amount: string;
  currency: string;
  status: RefundStatus;
  reason: string;
  createdAt: string;
  createdBy: string;
}

export interface PaymentTransactionResponse {
  id: string;
  bookingRef: string;
  target:
    | { kind: 'booking'; bookingId: string }
    | { kind: 'class_seat'; classSessionId: string; customerId: string };
  providerPaymentId: string | null;
  amount: string;
  currency: string;
  kind: PaymentKind;
  status: PaymentStatus;
  bookingPaymentStatus: BookingPaymentStatus;
  capture: boolean;
  cancellationReason: string | null;
  paymentMethod: string | null;
  paymentMethodTitle: string | null;
  commission: string | null;
  refundedAmount: string;
  refundableAmount: string;
  testMode: boolean;
  holdExpiresAt: string;
  captureExpiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
  refunds: PaymentRefundResponse[];
}

export interface FindBusinessPaymentTransactionsQuery {
  status?: PaymentStatus;
  from?: string; // ISO 8601 UTC
  to?: string; // ISO 8601 UTC
  cursor?: string;
  limit?: number;
}

export interface FindBusinessPaymentTransactionsResponse {
  transactions: PaymentTransactionResponse[];
  nextCursor: string | null;
}

/** Null when the booking has no online payment. */
export type FindTargetPaymentTransactionResponse = PaymentTransactionResponse | null;

export interface RefundPaymentTransactionInput {
  /** Leave out to refund everything that's left. */
  amount?: string;
  reason: string;
}

// --- Booking page ---

/** Returned with a booking that takes a payment, for the checkout widget. */
export interface CheckoutPaymentResponse {
  transactionId: string;
  /** For `new YooMoneyCheckoutWidget({ confirmation_token })`. Shown once. */
  confirmationToken: string;
  amount: string;
  currency: string;
  kind: PaymentKind;
  holdExpiresAt: string;
}

export interface PublicPaymentStatusResponse {
  transactionId: string;
  status: PaymentStatus;
  bookingPaymentStatus: BookingPaymentStatus;
  bookingRef: string;
  amount: string;
  currency: string;
  holdExpiresAt: string;
  /** The booking was released because the payment didn't go through in time. */
  released: boolean;
}
