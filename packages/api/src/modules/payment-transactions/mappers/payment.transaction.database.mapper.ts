import {
  normalizeAmount,
  PaymentRefund,
  PaymentTransaction,
} from '@pikslots/domain';
import type { PaymentContact, PaymentTarget } from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import type {
  PaymentRefundTableInsert,
  PaymentRefundTableSelect,
  PaymentTransactionTableInsert,
  PaymentTransactionTableSelect,
} from '../../../shared/database/schema/payment.transaction.table';

function jsonObject<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return (value as T) ?? fallback;
}

export const PaymentTransactionMapper = {
  toDomain(row: PaymentTransactionTableSelect): PaymentTransaction {
    const target: PaymentTarget =
      row.target_kind === 'booking'
        ? { kind: 'booking', bookingId: row.booking_id ?? '' }
        : {
            kind: 'class_seat',
            classSessionId: row.class_session_id ?? '',
            customerId: row.customer_id ?? '',
          };
    return PaymentTransaction.reconstitute({
      id: row.id,
      businessId: row.business_id,
      providerId: row.provider_id,
      target,
      bookingRef: row.booking_ref,
      contact: jsonObject<PaymentContact>(row.contact, {
        firstName: '',
        lastName: '',
        email: null,
        phone: null,
      }),
      providerName: row.provider_name,
      providerPaymentId: row.provider_payment_id,
      idempotenceKey: row.idempotence_key,
      amount: normalizeAmount(row.amount),
      currency: row.currency,
      kind: row.kind,
      capture: row.capture,
      holdsSlot: row.holds_slot,
      status: row.status,
      cancellationReason: row.cancellation_reason,
      paymentMethod: row.payment_method,
      paymentMethodTitle: row.payment_method_title,
      commission:
        row.commission === null ? null : normalizeAmount(row.commission),
      testMode: row.test_mode,
      holdExpiresAt: row.hold_expires_at,
      captureExpiresAt: row.capture_expires_at,
      paidAt: row.paid_at,
      refundedAmount: normalizeAmount(row.refunded_amount),
      ...persistenceAuditToDomain(row),
    });
  },

  toPersistence(
    transaction: PaymentTransaction,
  ): PaymentTransactionTableInsert {
    const target = transaction.target;
    return {
      id: transaction.id,
      business_id: transaction.businessId,
      provider_id: transaction.providerId,
      target_kind: target.kind,
      booking_id: target.kind === 'booking' ? target.bookingId : null,
      class_session_id:
        target.kind === 'class_seat' ? target.classSessionId : null,
      customer_id: target.kind === 'class_seat' ? target.customerId : null,
      booking_ref: transaction.bookingRef,
      contact: JSON.stringify(transaction.contact),
      provider_name: transaction.providerName,
      provider_payment_id: transaction.providerPaymentId,
      idempotence_key: transaction.idempotenceKey,
      amount: transaction.amount,
      currency: transaction.currency,
      kind: transaction.kind,
      capture: transaction.capture,
      holds_slot: transaction.holdsSlot,
      status: transaction.status,
      cancellation_reason: transaction.cancellationReason,
      payment_method: transaction.paymentMethod,
      payment_method_title: transaction.paymentMethodTitle,
      commission: transaction.commission,
      test_mode: transaction.testMode,
      hold_expires_at: transaction.holdExpiresAt,
      capture_expires_at: transaction.captureExpiresAt,
      paid_at: transaction.paidAt,
      refunded_amount: transaction.refundedAmount,
      ...domainAuditToPersistence(transaction),
    };
  },
};

export const PaymentRefundMapper = {
  toDomain(row: PaymentRefundTableSelect): PaymentRefund {
    return PaymentRefund.reconstitute({
      id: row.id,
      transactionId: row.transaction_id,
      businessId: row.business_id,
      providerRefundId: row.provider_refund_id,
      idempotenceKey: row.idempotence_key,
      amount: normalizeAmount(row.amount),
      currency: row.currency,
      status: row.status,
      reason: row.reason,
      createdAt: row.created_at,
      createdBy: row.created_by,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    });
  },

  toPersistence(refund: PaymentRefund): PaymentRefundTableInsert {
    return {
      id: refund.id,
      transaction_id: refund.transactionId,
      business_id: refund.businessId,
      provider_refund_id: refund.providerRefundId,
      idempotence_key: refund.idempotenceKey,
      amount: refund.amount,
      currency: refund.currency,
      status: refund.status,
      reason: refund.reason,
      created_at: refund.createdAt,
      created_by: refund.createdBy,
      updated_at: refund.updatedAt,
      updated_by: refund.updatedBy,
    };
  },
};
