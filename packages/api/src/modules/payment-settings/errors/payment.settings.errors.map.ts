import { HttpStatus } from '@nestjs/common';
import type {
  BusinessNotFoundError,
  InfrastructureError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

export type PaymentSettingsError =
  | BusinessNotFoundError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const respond =
  (status: HttpStatus) =>
  (error: { message: string }): PikslotsBaseErrorResponse =>
    new PikslotsBaseErrorResponse(error.message, status);

const paymentSettingsErrorMap: Record<
  PaymentSettingsError['kind'],
  (error: PaymentSettingsError) => PikslotsBaseErrorResponse
> = {
  business_not_found: respond(HttpStatus.NOT_FOUND),
  validation: respond(HttpStatus.BAD_REQUEST),
  unauthorized: respond(HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapPaymentSettingsError(
  error: PaymentSettingsError,
): PikslotsBaseErrorResponse {
  return paymentSettingsErrorMap[error.kind](error);
}
