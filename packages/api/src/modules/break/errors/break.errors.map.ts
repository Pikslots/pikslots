import { HttpStatus } from '@nestjs/common';
import type {
  BreakConflictError,
  BreakNotFoundError,
  InfrastructureError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type BreakError =
  | BreakNotFoundError
  | BreakConflictError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const breakErrorMap: Record<
  BreakError['kind'],
  (error: BreakError) => PikslotsBaseErrorResponse
> = {
  break_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  break_conflict: (error) =>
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

export function mapBreakError(error: BreakError): PikslotsBaseErrorResponse {
  return breakErrorMap[error.kind](error);
}
