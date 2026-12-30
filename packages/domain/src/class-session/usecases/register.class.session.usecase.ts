import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type { ClassNotFoundError } from '../../class';
import type { CustomerNotFoundError } from '../../customer';
import type { UserNotFoundError } from '../../user';
import type { ClassSessionConflictError, SeatsExceededError } from '../errors';
import type { ClassSession } from '../class.session.entity';

export interface RegisterClassSessionCommand {
  businessId: string;
  classId: string;
  userId: string; // provider
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  cost: number;
  durationInMins: number;
  seats: number;
  customerIds: string[];
  label?: string | null;
  notes?: string | null;
  videoLink?: string | null;
  createdBy: string;
}

export type RegisterClassSessionError =
  | UnauthorizedError
  | ClassNotFoundError
  | UserNotFoundError
  | CustomerNotFoundError
  | SeatsExceededError
  | ClassSessionConflictError
  | ValidationError
  | InfrastructureError;

export const IRegisterClassSessionUseCase = Symbol('IRegisterClassSessionUseCase');

export interface RegisterClassSessionUseCase {
  execute(
    command: RegisterClassSessionCommand,
  ): Promise<Result<ClassSession, RegisterClassSessionError>>;
}
