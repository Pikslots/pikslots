import { Inject, Injectable } from '@nestjs/common';
import {
  ISessionRepository,
  IUserRepository,
  InfrastructureError,
  Result,
  User,
  err,
  ok,
} from '@pikslots/domain';
import type {
  SessionRepository,
  UserAlreadyExistsError,
  UserNotFoundError,
  UpdateUserProfileCommand,
  UpdateUserProfileUseCase,
  UserRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';

@Injectable()
export class UpdateUserProfileUseCaseImpl implements UpdateUserProfileUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateUserProfileCommand,
  ): Promise<
    Result<
      User,
      | UserNotFoundError
      | UserAlreadyExistsError
      | UnauthorizedError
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
    const isSelf = this.securityContext.userId === command.userId;
    const isPartOfSameBusiness =
      this.securityContext.businessId === target.businessId;

    if (
      !User.canUpdateProfile(
        callerRole,
        target.role,
        isSelf,
        isPartOfSameBusiness,
      )
    ) {
      return err<UnauthorizedError>({
        kind: 'unauthorized',
        message: `Cannot perform the operation. Role: ${this.securityContext.role}`,
        timestamp: new Date(),
      });
    }

    const isRoleChange =
      command.role !== undefined && command.role !== target.role;

    if (
      isRoleChange &&
      !User.canChangeRole(
        callerRole,
        target.role,
        command.role!,
        isSelf,
        isPartOfSameBusiness,
      )
    ) {
      return err<UnauthorizedError>({
        kind: 'unauthorized',
        message: `You are not allowed to change this user's role. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    const updated = target.updateProfile({
      name: { firstName: command.firstName, lastName: command.lastName },
      phone: command.phone ?? null,
      email: command.email,
      role: command.role,
      updatedBy: this.securityContext.userId,
    });

    const updateResult = await this.userRepository.updateProfile(updated);

    if (!updateResult.ok) return err(updateResult.error);

    if (isRoleChange) {
      const ended = await this.endSessionsOf(updated.id);
      if (!ended.ok) return err(ended.error);
    }

    return ok(updated);
  }

  /**
   * A session carries the role the user had when they signed in, so a role
   * change ends every session they hold. They sign in again with the new role.
   */
  private async endSessionsOf(
    userId: string,
  ): Promise<Result<void, InfrastructureError>> {
    const sessions = await this.sessionRepository.findAllByUserId(userId);
    if (sessions.ok) await this.sessionCacheService.removeMany(sessions.value); // The session middleware reads the cache first.

    return this.sessionRepository.deleteAllByUserId(userId);
  }
}
