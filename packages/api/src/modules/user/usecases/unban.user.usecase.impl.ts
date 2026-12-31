import { Inject, Injectable } from '@nestjs/common';
import {
  IUserRepository,
  InfrastructureError,
  Result,
  User,
  err,
  ok,
} from '@pikslots/domain';
import type {
  UnbanUserCommand,
  UnbanUserUseCase,
  UserManagementNotAuthorizedError,
  UserNotFoundError,
  UserNotSuspendedError,
  UserRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

@Injectable()
export class UnbanUserUseCaseImpl implements UnbanUserUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UnbanUserCommand,
  ): Promise<
    Result<
      User,
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | UserNotSuspendedError
      | InfrastructureError
    >
  > {
    const findResult = await this.userRepository.findById(command.userId);
    if (!findResult.ok) return err(findResult.error as InfrastructureError);

    const target = findResult.value;

    if (!target) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        by: 'id',
        value: command.userId,
        message: `User not found against ${command.userId}`,
        timestamp: new Date(),
      });
    }

    const callerRole = this.securityContext.role;
    const isSelf = this.securityContext.userId === target.id;
    const isPartOfSameBusiness =
      this.securityContext.businessId === target.businessId;

    if (
      !User.canManageUser(callerRole, target.role, isSelf, isPartOfSameBusiness)
    ) {
      return err<UserManagementNotAuthorizedError>({
        kind: 'user_management_not_authorized',
        callerRole,
        targetRole: target.role,
        message: `You are not allowed to unban this user. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    if (target.status !== 'suspended') {
      return err<UserNotSuspendedError>({
        kind: 'user_not_suspended',
        status: target.status,
        message: 'This user is not banned',
        timestamp: new Date(),
      });
    }

    const unbanned = target.unsuspend(this.securityContext.userId);

    const updateResult = await this.userRepository.update(unbanned);
    if (!updateResult.ok) return err(updateResult.error);

    return ok(unbanned);
  }
}
