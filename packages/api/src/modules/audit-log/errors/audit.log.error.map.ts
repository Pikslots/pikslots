import { HttpStatus } from '@nestjs/common';
import { InfrastructureError, UnauthorizedError } from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type AuditLogError = UnauthorizedError | InfrastructureError;

const auditLogErrorMap: Record<
  AuditLogError['kind'],
  (error: AuditLogError) => PikslotsBaseErrorResponse
> = {
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapAuditLogError(
  error: AuditLogError,
): PikslotsBaseErrorResponse {
  return auditLogErrorMap[error.kind](error);
}
