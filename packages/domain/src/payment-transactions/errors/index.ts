import type { ErrorShape } from '../../shared';

/** No payment transaction was found for the given id. */
export type PaymentTransactionNotFoundError = ErrorShape & {
  kind: 'payment_transaction_not_found';
  by: 'id' | 'provider_payment_id' | 'booking';
  value: string;
};

/** The transaction can't do this now, e.g. capturing one that isn't waiting for capture. */
export type PaymentTransactionStateError = ErrorShape & {
  kind: 'payment_transaction_state';
  status: string;
};
