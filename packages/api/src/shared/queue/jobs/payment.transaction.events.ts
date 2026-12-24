import type { PaymentWebhookEvent } from '@pikslots/domain';
import type { Job } from 'bullmq';

export const PAYMENT_TRANSACTION_JOBS = {
  /** A YooKassa notification: re-fetch the object and apply it. */
  WEBHOOK: 'payment.transaction.webhook',
  /** The slot hold ran out: release the booking if the payment isn't paid. */
  EXPIRE_HOLD: 'payment.transaction.expire.hold',
  /** Re-fetch one transaction (reconciliation, for missed webhooks). */
  SYNC: 'payment.transaction.sync',
} as const;

/** Never the body of the notification: only what is needed to re-fetch it. */
export interface PaymentWebhookJobData {
  providerId: string;
  event: PaymentWebhookEvent;
  objectId: string;
}

export interface PaymentTransactionIdJobData {
  transactionId: string;
}

export type PaymentTransactionJob =
  | Job<PaymentWebhookJobData, void, typeof PAYMENT_TRANSACTION_JOBS.WEBHOOK>
  | Job<
      PaymentTransactionIdJobData,
      void,
      typeof PAYMENT_TRANSACTION_JOBS.EXPIRE_HOLD
    >
  | Job<
      PaymentTransactionIdJobData,
      void,
      typeof PAYMENT_TRANSACTION_JOBS.SYNC
    >;

/**
 * Fixed job ids skip a duplicate while one is waiting: the same notification
 * delivered twice, or two instances running the same scheduler tick.
 */
export const paymentTransactionJobIds = {
  webhook: (data: PaymentWebhookJobData) =>
    `payment-webhook-${data.providerId}-${data.event}-${data.objectId}`,
  expireHold: (transactionId: string) => `payment-expire-${transactionId}`,
  sync: (transactionId: string) => `payment-sync-${transactionId}`,
};
