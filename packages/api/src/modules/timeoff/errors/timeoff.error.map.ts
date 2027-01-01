import { HttpStatus } from '@nestjs/common';
import {
  InfrastructureError,
  TimeOffNotFound,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type TimeoffError =
  | TimeOffNotFound
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const timeoffErrorMap: Record<
  TimeoffError['kind'],
  (error: TimeoffError) => PikslotsBaseErrorResponse
> = {
  timeoff_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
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

export function mapTimeoffError(
  error: TimeoffError,
): PikslotsBaseErrorResponse {
  return timeoffErrorMap[error.kind](error);
}
