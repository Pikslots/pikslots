import { HttpStatus } from '@nestjs/common';
import type {
  ClassNotFoundError,
  ClassSessionConflictError,
  ClassSessionNotFoundError,
  CustomerNotFoundError,
  InfrastructureError,
  SeatsExceededError,
  UnauthorizedError,
  UserNotFoundError,
  ValidationError,
} from '@pikslots/domain';
import type { SeatsExceededErrorDetails as SharedSeatsExceededErrorDetails } from '@pikslots/shared';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ClassSessionError =
  | ClassSessionNotFoundError
  | ClassNotFoundError
  | UserNotFoundError
  | CustomerNotFoundError
  | SeatsExceededError
  | ClassSessionConflictError
  | ValidationError
  | UnauthorizedError
  | InfrastructureError;

/**
 * 409 for seats_exceeded carries the counts so the UI can offer
 * "Update seat count from X to Y for this session only?".
 */
export class SeatsExceededErrorResponse extends PikslotsBaseErrorResponse {
  readonly kind = 'seats_exceeded';
  readonly details: SharedSeatsExceededErrorDetails;

  constructor(error: SeatsExceededError) {
    super(error.message, HttpStatus.CONFLICT);
    this.details = { guests: error.guests, seats: error.seats };
  }
}

const classSessionErrorMap: Record<
  ClassSessionError['kind'],
  (error: ClassSessionError) => PikslotsBaseErrorResponse
> = {
  class_session_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  class_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  user_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  customer_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  seats_exceeded: (error) =>
    new SeatsExceededErrorResponse(error as SeatsExceededError),
  class_session_conflict: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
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

export function mapClassSessionError(
  error: ClassSessionError,
): PikslotsBaseErrorResponse {
  return classSessionErrorMap[error.kind](error);
}
