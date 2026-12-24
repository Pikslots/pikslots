import {
  compareAmounts,
  normalizeAmount,
  subtractAmounts,
} from '@pikslots/domain';
import type {
  PaymentCurrency,
  ProviderPayment,
  ProviderPaymentState,
  ProviderReceipt,
  ProviderRefund,
} from '@pikslots/domain';
import type { YooKassaPayment, YooKassaRefund } from './yookassa.types';

// YooKassa's JSON to and from Pikslots' provider types.

/** YooKassa caps a payment's description at 128 characters. */
export const DESCRIPTION_MAX = 128;

export function truncate(text: string, max = DESCRIPTION_MAX): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** YooKassa's payment as the provider-neutral state the domain applies. */
export function toProviderState(
  payment: YooKassaPayment,
): ProviderPaymentState {
  const amount = normalizeAmount(payment.amount.value);
  const income = payment.income_amount
    ? normalizeAmount(payment.income_amount.value)
    : null;
  const commission =
    income !== null && compareAmounts(amount, income) >= 0
      ? subtractAmounts(amount, income)
      : null;
  const card = payment.payment_method?.card?.last4
    ? `*${payment.payment_method.card.last4}`
    : null;

  return {
    status: payment.status,
    paid: payment.paid,
    amount,
    cancellationReason: payment.cancellation_details?.reason ?? null,
    paymentMethod: payment.payment_method?.type ?? null,
    paymentMethodTitle:
      payment.payment_method?.title ??
      (card && payment.payment_method?.card?.card_type
        ? `${payment.payment_method.card.card_type} ${card}`
        : card),
    captureExpiresAt:
      payment.status === 'waiting_for_capture' && payment.expires_at
        ? new Date(payment.expires_at)
        : null,
    capturedAt: payment.captured_at ? new Date(payment.captured_at) : null,
    commission,
    refundedAmount: payment.refunded_amount
      ? normalizeAmount(payment.refunded_amount.value)
      : '0.00',
    testMode: payment.test,
  };
}

export function toProviderPayment(payment: YooKassaPayment): ProviderPayment {
  return {
    providerPaymentId: payment.id,
    metadata: payment.metadata ?? {},
    state: toProviderState(payment),
  };
}

export function toProviderRefund(refund: YooKassaRefund): ProviderRefund {
  return {
    providerRefundId: refund.id,
    providerPaymentId: refund.payment_id,
    status: refund.status,
    amount: normalizeAmount(refund.amount.value),
  };
}

export function toYooKassaReceipt(receipt: ProviderReceipt) {
  return {
    customer: receipt.customer,
    ...(receipt.taxSystemCode !== null && {
      tax_system_code: receipt.taxSystemCode,
    }),
    items: receipt.items.map((item) => ({
      description: truncate(item.description),
      quantity: item.quantity,
      amount: item.amount,
      vat_code: item.vatCode,
      payment_subject: item.paymentSubject,
      payment_mode: item.paymentMode,
    })),
  };
}

export const toYooKassaAmount = (value: {
  value: string;
  currency: PaymentCurrency;
}) => ({
  value: normalizeAmount(value.value),
  currency: value.currency,
});
