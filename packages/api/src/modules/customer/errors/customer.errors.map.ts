import { HttpStatus } from '@nestjs/common';
import type {
  CustomerAlreadyExistsError,
  CustomerImportAlreadyActiveError,
  CustomerImportFileInvalidError,
  CustomerImportInvalidStateError,
  CustomerImportNotFoundError,
  CustomerNotFoundError,
  HasUpcomingBookingsError,
  InfrastructureError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { HasUpcomingBookingsResponse } from '../../booking/errors/has.upcoming.bookings.error';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type CustomerError =
  | CustomerNotFoundError
  | CustomerAlreadyExistsError
  | HasUpcomingBookingsError
  | CustomerImportNotFoundError
  | CustomerImportAlreadyActiveError
  | CustomerImportInvalidStateError
  | CustomerImportFileInvalidError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const customerErrorMap: Record<
  CustomerError['kind'],
  (error: CustomerError) => PikslotsBaseErrorResponse
> = {
  has_upcoming_bookings: (error) =>
    new HasUpcomingBookingsResponse(error as HasUpcomingBookingsError),
  customer_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  customer_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  customer_import_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  customer_import_already_active: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  customer_import_invalid_state: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  customer_import_file_invalid: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  validation: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapCustomerError(
  error: CustomerError,
): PikslotsBaseErrorResponse {
  return customerErrorMap[error.kind](error);
}
