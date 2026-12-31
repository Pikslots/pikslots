import { HttpStatus } from '@nestjs/common';
import type {
  InfrastructureError,
  PaymentOAuthError,
  PaymentProviderAuthError,
  PaymentProviderExistsError,
  PaymentProviderNotFoundError,
  PaymentProviderRejectedError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

/** Errors any payment module can return: the provider's, and the common ones. */
export type PaymentProviderError =
  | PaymentProviderNotFoundError
  | PaymentProviderExistsError
  | PaymentProviderAuthError
  | PaymentProviderRejectedError
  | PaymentOAuthError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const respond =
  (status: HttpStatus) =>
  (error: { message: string }): PikslotsBaseErrorResponse =>
    new PikslotsBaseErrorResponse(error.message, status);

const paymentProviderErrorMap: Record<
  PaymentProviderError['kind'],
  (error: PaymentProviderError) => PikslotsBaseErrorResponse
> = {
  payment_provider_not_found: respond(HttpStatus.NOT_FOUND),
  payment_provider_exists: respond(HttpStatus.CONFLICT),
  // the business's YooKassa credentials, not the caller's session
  payment_provider_auth: respond(HttpStatus.BAD_REQUEST),
  payment_provider_rejected: (error) =>
    new PikslotsBaseErrorResponse(
      `YooKassa refused the request: ${error.message}`,
      HttpStatus.BAD_GATEWAY,
    ),
  payment_oauth: (error) =>
    new PikslotsBaseErrorResponse(
      error.message,
      (error as PaymentOAuthError).reason === 'not_configured'
        ? HttpStatus.NOT_FOUND
        : HttpStatus.BAD_REQUEST,
    ),
  validation: respond(HttpStatus.BAD_REQUEST),
  unauthorized: respond(HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapPaymentProviderError(
  error: PaymentProviderError,
): PikslotsBaseErrorResponse {
  return paymentProviderErrorMap[error.kind](error);
}
