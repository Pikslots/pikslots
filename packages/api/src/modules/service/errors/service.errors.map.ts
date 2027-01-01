import { HttpStatus } from '@nestjs/common';
import type {
  InfrastructureError,
  ServiceAlreadyExistsError,
  HasUpcomingBookingsError,
  ServiceNotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { HasUpcomingBookingsResponse } from '../../booking/errors/has.upcoming.bookings.error';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ServiceError =
  | ServiceNotFoundError
  | ServiceAlreadyExistsError
  | HasUpcomingBookingsError
  | UnauthorizedError
  | InfrastructureError
  | ValidationError;

const serviceErrorMap: Record<
  ServiceError['kind'],
  (error: ServiceError) => PikslotsBaseErrorResponse
> = {
  service_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  has_upcoming_bookings: (error) =>
    new HasUpcomingBookingsResponse(error as HasUpcomingBookingsError),
  service_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  validation: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapServiceError(
  error: ServiceError,
): PikslotsBaseErrorResponse {
  return serviceErrorMap[error.kind](error);
}
