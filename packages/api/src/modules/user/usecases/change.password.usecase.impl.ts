import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ISessionRepository,
  IUserRepository,
  InfrastructureError,
  Result,
  err,
  ok,
  User,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  ChangePasswordCommand,
  ChangePasswordUseCase,
  IncorrectPasswordError,
  PasswordUnchangedError,
  SessionRepository,
  UserNotFoundError,
  UserRepository,
  UserPasswordChangedJobData,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
  USER_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { USER_NOTIFICATION_JOBS } from '../../../shared/queue/jobs';
import type {
  AuditLogJobName,
  UserNotificationJobName,
} from '../../../shared/queue/jobs';

@Injectable()
export class ChangePasswordUseCaseImpl implements ChangePasswordUseCase {
  private readonly logger = new Logger(ChangePasswordUseCaseImpl.name);

  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly passwordHashingService: PasswordHashingService,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
    @InjectQueue(USER_NOTIFICATION_QUEUE)
    private readonly notificationQueue: Queue<
      UserPasswordChangedJobData,
      void,
      UserNotificationJobName
    >,
  ) {}

  async execute(
    command: ChangePasswordCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | IncorrectPasswordError
      | PasswordUnchangedError
      | UserNotFoundError
      | InfrastructureError
    >
  > {
    const findResult = await this.userRepository.findById(command.userId);

    if (!findResult.ok) return err(findResult.error);

    const user = findResult.value;

    if (!user) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        by: 'id',
        value: command.userId,
        message: `User not found: ${command.userId}`,
        timestamp: new Date(),
      });
    }

    const passwordMatches = await this.passwordHashingService.compare(
      command.currentPassword,
      user.password,
    );

    if (!passwordMatches) {
      return err<IncorrectPasswordError>({
        kind: 'incorrect_password',
        message: 'Your current password is incorrect.',
        timestamp: new Date(),
      });
    }

    if (command.newPassword === command.currentPassword) {
      return err<PasswordUnchangedError>({
        kind: 'password_unchanged',
        message: 'Your new password must be different from your current one.',
        timestamp: new Date(),
      });
    }

    // Read before the password changes: without this list the other devices can't be signed out
    const sessionsResult = await this.sessionRepository.findAllByUserId(
      user.id,
    );

    if (!sessionsResult.ok) return err(sessionsResult.error);

    const hashedPassword = await this.passwordHashingService.hash(
      command.newPassword,
    );

    const updated = user.changePassword(hashedPassword, user.id);

    const updateResult = await this.userRepository.update(updated);

    if (!updateResult.ok) return err(updateResult.error);

    // Straight after the save: the user hears about the change even if a later step fails
    await this.queuePasswordChangedEmail(updated);

    await this.sessionCacheService.removeMany(
      sessionsResult.value.filter(
        (session) => session.id !== command.currentSessionId,
      ),
    );

    const deleteResult = await this.sessionRepository.deleteOthersByUserId(
      user.id,
      command.currentSessionId,
    );

    if (!deleteResult.ok) return err(deleteResult.error);

    await this.logPasswordChangedAudit(updated);

    return ok({ message: 'success' });
  }

  /** The password has already changed, so a queue problem is logged rather than failing the request. */
  private async queuePasswordChangedEmail(user: User): Promise<void> {
    try {
      await this.notificationQueue.add(
        USER_NOTIFICATION_JOBS.PASSWORD_CHANGED,
        {
          email: user.email,
          firstName: user.name.firstName,
          businessId: user.businessId,
          changedAt: new Date().toISOString(),
        },
      );
    } catch (cause) {
      this.logger.error(
        `Failed to queue the password changed email of user ${user.id}`,
        cause instanceof Error ? cause.stack : String(cause),
      );
    }
  }

  private async logPasswordChangedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: user.id,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_CHANGED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) changed their password`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_CHANGED,
      payload,
    );
  }
}
