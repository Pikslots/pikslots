import { HttpStatus } from '@nestjs/common';
import {
  type InfrastructureError,
  type ServiceUserAssignmentAlreadyExistsError,
  type ServiceUserAssignmentNotFoundError,
  type UnauthorizedError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ServiceUserAssignmentError =
  | ServiceUserAssignmentAlreadyExistsError
  | ServiceUserAssignmentNotFoundError
  | UnauthorizedError
  | InfrastructureError;

const serviceUserAssignmentErrorMap: Record<
  ServiceUserAssignmentError['kind'],
  (error: ServiceUserAssignmentError) => PikslotsBaseErrorResponse
> = {
  service_user_assignment_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  service_user_assignment_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapServiceUserAssignmentError(
  error: ServiceUserAssignmentError,
): PikslotsBaseErrorResponse {
  return serviceUserAssignmentErrorMap[error.kind](error);
}
