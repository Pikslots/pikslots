import type { PaymentTransactionStateError } from '@pikslots/domain';

export const paymentState = (
  status: string,
  message: string,
): PaymentTransactionStateError => ({
  kind: 'payment_transaction_state',
  status,
  message,
  timestamp: new Date(),
});

/** Clamps a requested page size to 1–max, `fallback` when none was given. */
export function pageLimit(
  limit: number | undefined,
  fallback: number,
  max: number,
): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.min(Math.max(Math.trunc(limit), 1), max);
}
