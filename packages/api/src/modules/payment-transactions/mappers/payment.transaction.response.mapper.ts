import type {
  PaymentRefund,
  PaymentTransaction,
  PaymentTransactionWithRefunds,
} from '@pikslots/domain';
import type {
  CheckoutPaymentResponse,
  PaymentRefundResponse,
  PaymentTransactionResponse,
  PublicPaymentStatusResponse,
} from '@pikslots/shared';

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export const PaymentTransactionResponseMapper = {
  refund(refund: PaymentRefund): PaymentRefundResponse {
    return {
      id: refund.id,
      providerRefundId: refund.providerRefundId,
      amount: refund.amount,
      currency: refund.currency,
      status: refund.status,
      reason: refund.reason,
      createdAt: refund.createdAt.toISOString(),
      createdBy: refund.createdBy,
    };
  },

  transaction({
    transaction: payment,
    refunds,
  }: PaymentTransactionWithRefunds): PaymentTransactionResponse {
    return {
      id: payment.id,
      bookingRef: payment.bookingRef,
      target: payment.target,
      providerPaymentId: payment.providerPaymentId,
      amount: payment.amount,
      currency: payment.currency,
      kind: payment.kind,
      status: payment.status,
      bookingPaymentStatus: payment.bookingPaymentStatus,
      capture: payment.capture,
      cancellationReason: payment.cancellationReason,
      paymentMethod: payment.paymentMethod,
      paymentMethodTitle: payment.paymentMethodTitle,
      commission: payment.commission,
      refundedAmount: payment.refundedAmount,
      refundableAmount: payment.refundableAmount,
      testMode: payment.testMode,
      holdExpiresAt: payment.holdExpiresAt.toISOString(),
      captureExpiresAt: iso(payment.captureExpiresAt),
      paidAt: iso(payment.paidAt),
      createdAt: payment.createdAt.toISOString(),
      refunds: refunds.map((refund) =>
        PaymentTransactionResponseMapper.refund(refund),
      ),
    };
  },

  checkout(
    payment: PaymentTransaction,
    confirmationToken: string,
  ): CheckoutPaymentResponse {
    return {
      transactionId: payment.id,
      confirmationToken,
      amount: payment.amount,
      currency: payment.currency,
      kind: payment.kind,
      holdExpiresAt: payment.holdExpiresAt.toISOString(),
    };
  },

  /** For the booking page: no contact details, no provider ids. */
  publicStatus(payment: PaymentTransaction): PublicPaymentStatusResponse {
    return {
      transactionId: payment.id,
      status: payment.status,
      bookingPaymentStatus: payment.bookingPaymentStatus,
      bookingRef: payment.bookingRef,
      amount: payment.amount,
      currency: payment.currency,
      holdExpiresAt: payment.holdExpiresAt.toISOString(),
      // a required payment that failed while pending frees the slot; one set
      // aside for a retry, or an authorization the business cancelled, doesn't
      released:
        payment.status === 'canceled' &&
        payment.holdsSlot &&
        !['replaced', 'canceled_by_merchant'].includes(
          payment.cancellationReason ?? '',
        ),
    };
  },
};
