import { HttpStatus } from '@nestjs/common';
import {
  type ClassGroupAlreadyExistsInBusinessError,
  type ClassGroupNotFoundError,
  type InfrastructureError,
  type UnauthorizedError,
  type ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ClassGroupError =
  | ClassGroupAlreadyExistsInBusinessError
  | ClassGroupNotFoundError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const classGroupErrorMap: Record<
  ClassGroupError['kind'],
  (error: ClassGroupError) => PikslotsBaseErrorResponse
> = {
  class_group_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  class_group_not_found: (error) =>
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

export function mapClassGroupError(
  error: ClassGroupError,
): PikslotsBaseErrorResponse {
  return classGroupErrorMap[error.kind](error);
}
