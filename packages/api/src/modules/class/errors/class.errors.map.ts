import { HttpStatus } from '@nestjs/common';
import type {
  ClassNotFoundError,
  InfrastructureError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ClassError =
  | ClassNotFoundError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const classErrorMap: Record<
  ClassError['kind'],
  (error: ClassError) => PikslotsBaseErrorResponse
> = {
  class_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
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
