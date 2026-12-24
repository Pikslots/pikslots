import { HttpStatus } from '@nestjs/common';
import type {
  OnlinePaymentsUnavailableError,
  PaymentTransactionNotFoundError,
  PaymentTransactionStateError,
} from '@pikslots/domain';
import {
  mapPaymentProviderError,
  type PaymentProviderError,
} from 'src/modules/payment-providers/errors/payment.providers.errors.map';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';

export type PaymentTransactionError =
  | PaymentTransactionNotFoundError
  | PaymentTransactionStateError
  | OnlinePaymentsUnavailableError
  | PaymentProviderError;

const respond =
  (status: HttpStatus) =>
  (error: { message: string }): PikslotsBaseErrorResponse =>
    new PikslotsBaseErrorResponse(error.message, status);

const transactionErrorMap: Record<
  Exclude<PaymentTransactionError, PaymentProviderError>['kind'],
  (error: PaymentTransactionError) => PikslotsBaseErrorResponse
> = {
  payment_transaction_not_found: respond(HttpStatus.NOT_FOUND),
  payment_transaction_state: respond(HttpStatus.CONFLICT),
  online_payments_unavailable: respond(HttpStatus.CONFLICT),
};

export function mapPaymentTransactionError(
  error: PaymentTransactionError,
): PikslotsBaseErrorResponse {
  switch (error.kind) {
    case 'payment_transaction_not_found':
    case 'payment_transaction_state':
    case 'online_payments_unavailable':
      return transactionErrorMap[error.kind](error);
    default:
      return mapPaymentProviderError(error);
  }
}
