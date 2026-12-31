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
  UpdateAppointmentRemindersCommand,
  UpdateAppointmentRemindersUseCase,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

@Injectable()
export class UpdateAppointmentRemindersUseCaseImpl implements UpdateAppointmentRemindersUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateAppointmentRemindersCommand,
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

    const updated = target.updateAppointmentReminders({
      appointmentReminders: command.appointmentReminders,
      updatedBy: callerId,
    });

    const updateResult = await this.userRepository.update(updated);

    if (!updateResult.ok) return err(updateResult.error);

    return ok(updated);
  }
}
