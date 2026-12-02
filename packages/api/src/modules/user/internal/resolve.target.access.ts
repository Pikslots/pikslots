import {
  err,
  ok,
  type InfrastructureError,
  type Result,
  type UserRepository,
  type UserRole,
} from '@pikslots/domain';
import type { SecurityContext } from 'src/shared/security/context/security.context';

export interface TargetAccess {
  targetRole: UserRole;
  targetBusinessId: string;
  isSelf: boolean;
  /** Compared against the target user's own business — never against request input */
  isPartOfSameBusiness: boolean;
}

/**
 * Loads the user being acted on and works out how the caller relates to them, for
 * permission checks such as User.canUpdateWorkingHours. Resolves to null when the
 * target user does not exist (or is deleted).
 */
export async function resolveTargetAccess(
  userRepository: UserRepository,
  securityContext: SecurityContext,
  targetUserId: string,
): Promise<Result<TargetAccess | null, InfrastructureError>> {
  const found = await userRepository.findById(targetUserId);
  if (!found.ok) return err(found.error as InfrastructureError);
  if (!found.value) return ok(null);

  const target = found.value;
  return ok({
    targetRole: target.role,
    targetBusinessId: target.businessId,
    isSelf: securityContext.userId === target.id,
    isPartOfSameBusiness: securityContext.businessId === target.businessId,
  });
}
