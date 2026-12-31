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
  UpdateNotificationPreferencesCommand,
  UpdateNotificationPreferencesUseCase,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

@Injectable()
export class UpdateNotificationPreferencesUseCaseImpl implements UpdateNotificationPreferencesUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateNotificationPreferencesCommand,
  ): Promise<Result<User, UserNotFoundError | InfrastructureError>> {
    const callerId = this.securityContext.userId;

    const findResult = await this.userRepository.findById(callerId);
    if (!findResult.ok) return err(findResult.error);

    const target = findResult.value;
    if (!target) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        by: 'id',
        value: callerId,
        message: `User not found against ${callerId}`,
        timestamp: new Date(),
      });
    }

    const updated = target.updateNotificationPreferences({
      notificationPreferences: command.notificationPreferences,
      updatedBy: callerId,
    });

    const updateResult = await this.userRepository.update(updated);
    if (!updateResult.ok) return err(updateResult.error);

    return ok(updated);
  }
}
