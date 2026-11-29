import { InjectQueue } from '@nestjs/bullmq';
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
  AuditLogJobDataShape,
  UpdateNotificationPreferencesCommand,
  UpdateNotificationPreferencesUseCase,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from 'src/shared/security/context/security.context';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';

@Injectable()
export class UpdateNotificationPreferencesUseCaseImpl implements UpdateNotificationPreferencesUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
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

    await this.logNotificationPreferencesUpdatedAudit(updated);

    return ok(updated);
  }

  private async logNotificationPreferencesUpdatedAudit(
    user: User,
  ): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: this.securityContext.userId,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_NOTIFICATION_PREFERENCES_UPDATED,
      description: `${user.name.firstName} ${user.name.lastName}'s notification preferences were updated`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_NOTIFICATION_PREFERENCES_UPDATED,
      payload,
    );
  }
}
