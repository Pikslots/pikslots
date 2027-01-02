import { HttpStatus } from '@nestjs/common';
import type {
  ClassNotFoundError,
  HasUpcomingBookingsError,
  InfrastructureError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import { HasUpcomingBookingsResponse } from '../../booking/errors/has.upcoming.bookings.error';

type ClassError =
  | ClassNotFoundError
  | HasUpcomingBookingsError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const classErrorMap: Record<
  ClassError['kind'],
  (error: ClassError) => PikslotsBaseErrorResponse
> = {
  class_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  has_upcoming_bookings: (error) =>
    new HasUpcomingBookingsResponse(error as HasUpcomingBookingsError),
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

export function mapClassError(error: ClassError): PikslotsBaseErrorResponse {
  return classErrorMap[error.kind](error);
}
