import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type { CustomerNotFoundError } from '../../customer';
import type { UserNotFoundError } from '../../user';
import type {
  ClassSessionConflictError,
  ClassSessionNotFoundError,
  SeatsExceededError,
} from '../errors';
import type { ClassSession } from '../class.session.entity';

/** The class can't be changed on an existing session, so there is no classId here. */
export interface EditClassSessionCommand {
  id: string;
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
  updatedBy: string;
}

export type EditClassSessionError =
  | UnauthorizedError
  | ClassSessionNotFoundError
  | UserNotFoundError
  | CustomerNotFoundError
  | SeatsExceededError
  | ClassSessionConflictError
  | ValidationError
  | InfrastructureError;

export const IEditClassSessionUseCase = Symbol('IEditClassSessionUseCase');

export interface EditClassSessionUseCase {
  execute(command: EditClassSessionCommand): Promise<Result<ClassSession, EditClassSessionError>>;
}
