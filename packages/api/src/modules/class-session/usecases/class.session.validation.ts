import {
  err,
  ok,
  type ClassSessionConflictError,
  type ClassSessionRepository,
  type CustomerNotFoundError,
  type InfrastructureError,
  type Result,
  type UserNotFoundError,
  type UserRepository,
  type ValidationError,
} from '@pikslots/domain';

/** Checks shared by register and edit. */
export function validateTimeRange(
  startTime: string,
  endTime: string,
  durationInMins: number,
): Result<void, ValidationError> {
  const isUtc = (value: string) =>
    value.endsWith('Z') && !isNaN(new Date(value).getTime());

  if (!isUtc(startTime) || !isUtc(endTime)) {
    return err<ValidationError>({
      kind: 'validation',
      message: 'startTime and endTime must be UTC ISO 8601 datetimes',
      timestamp: new Date(),
    });
  }
  if (new Date(endTime).getTime() <= new Date(startTime).getTime()) {
    return err<ValidationError>({
      kind: 'validation',
      message: 'endTime must be after startTime',
      timestamp: new Date(),
    });
  }
  const minutes =
    (new Date(endTime).getTime() - new Date(startTime).getTime()) / 60_000;
  if (minutes !== durationInMins) {
    return err<ValidationError>({
      kind: 'validation',
      message:
        'durationInMins must match the time between startTime and endTime',
      timestamp: new Date(),
    });
  }
  return ok(undefined);
}

/**
 * The provider must have no booking and no other class session in the
 * session's time, the same rule a booking follows. Times are compared in UTC.
 */
export async function validateProviderIsFree(
  classSessionRepository: ClassSessionRepository,
  session: {
    businessId: string;
    userId: string;
    startTime: string;
    endTime: string;
    excludeSessionId?: string;
  },
): Promise<Result<void, ClassSessionConflictError | InfrastructureError>> {
  const conflict = await classSessionRepository.hasProviderConflict(
    session.businessId,
    session.userId,
    session.startTime,
    session.endTime,
    session.excludeSessionId,
  );
  if (!conflict.ok) return err(conflict.error);

  if (conflict.value) {
    return err<ClassSessionConflictError>({
      kind: 'class_session_conflict',
      startTime: session.startTime,
      endTime: session.endTime,
      message: 'This team member already has a booking or class at that time',
      timestamp: new Date(),
    });
  }
  return ok(undefined);
}

/** The provider must be a team member of the session's business. */
export async function validateProvider(
  userRepository: UserRepository,
  userId: string,
  businessId: string,
): Promise<Result<void, UserNotFoundError | InfrastructureError>> {
  const found = await userRepository.findById(userId);
  if (!found.ok) return err(found.error);

  if (!found.value || found.value.businessId !== businessId) {
    return err<UserNotFoundError>({
      kind: 'user_not_found',
      by: 'id',
      value: userId,
      message: 'Provider not found in this business',
      timestamp: new Date(),
    });
  }
  return ok(undefined);
}

/** Every guest must be an existing customer of the session's business. */
export async function validateGuests(
  classSessionRepository: ClassSessionRepository,
  customerIds: string[],
  businessId: string,
): Promise<Result<void, CustomerNotFoundError | InfrastructureError>> {
  const unique = [...new Set(customerIds)];
  const existing = await classSessionRepository.findExistingCustomerIds(
    unique,
    businessId,
  );
  if (!existing.ok) return err(existing.error);

  const found = new Set(existing.value);
  const missing = unique.find((id) => !found.has(id));
  if (missing) {
    return err<CustomerNotFoundError>({
      kind: 'customer_not_found',
      by: 'id',
      value: missing,
      message: 'Guest not found in this business',
      timestamp: new Date(),
    });
  }
  return ok(undefined);
}
