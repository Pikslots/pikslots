import { err, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  Result,
  ServiceGroupRepository,
  UserRepository,
  ValidationError,
} from '@pikslots/domain';

const TEAM_MEMBER_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every assigned team member must belong to the same business',
  timestamp: new Date(),
};

const SERVICE_GROUP_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every service group must belong to the same business',
  timestamp: new Date(),
};

// Refuses team members and service groups that are not part of the service's own business.
export async function checkServiceReferences(
  businessId: string,
  userIds: string[],
  serviceGroupIds: string[],
  userRepository: UserRepository,
  serviceGroupRepository: ServiceGroupRepository,
): Promise<Result<void, ValidationError | InfrastructureError>> {
  const uniqueUserIds = [...new Set(userIds)];
  const usersFound = await userRepository.findAllByIds(uniqueUserIds);

  if (!usersFound.ok) return err(usersFound.error);

  const usersInBusiness = new Set(
    usersFound.value
      .filter((user) => user.businessId === businessId && !user.isDeleted)
      .map((user) => user.id),
  );

  if (!uniqueUserIds.every((id) => usersInBusiness.has(id)))
    return err(TEAM_MEMBER_NOT_IN_BUSINESS_ERROR);

  const groupsBelong = await serviceGroupRepository.allBelongToBusiness(
    serviceGroupIds,
    businessId,
  );

  if (!groupsBelong.ok) return err(groupsBelong.error);

  if (!groupsBelong.value) return err(SERVICE_GROUP_NOT_IN_BUSINESS_ERROR);

  return ok(undefined);
}
