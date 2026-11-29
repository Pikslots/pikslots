import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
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
  InvalidResetTokenError,
  ResetPasswordCommand,
  ResetPasswordUseCase,
  SessionRepository,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { PasswordResetCacheService } from 'src/shared/cache/password-reset/password.reset.cache.service';
import { SessionCacheService } from 'src/shared/cache/session/session.cache.service';
import { PasswordHashingService } from 'src/shared/security/hashing/password.hashing.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';

@Injectable()
export class ResetPasswordUseCaseImpl implements ResetPasswordUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly passwordResetCache: PasswordResetCacheService,
    private readonly passwordHashingService: PasswordHashingService,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: ResetPasswordCommand,
  ): Promise<
    Result<
      { message: 'success' },
      InvalidResetTokenError | UserNotFoundError | InfrastructureError
    >
  > {
    const userId = await this.passwordResetCache.consumeResetToken(
      command.resetToken,
    );

    if (!userId) {
      return err<InvalidResetTokenError>({
        kind: 'invalid_reset_token',
        message:
          'Your password reset session has expired. Please request a new code.',
        timestamp: new Date(),
      });
    }

    const findResult = await this.userRepository.findById(userId);

    if (!findResult.ok) return err(findResult.error);

    const user = findResult.value;

    if (!user) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        by: 'id',
        value: userId,
        message: `User not found: ${userId}`,
        timestamp: new Date(),
      });
    }

    const hashedPassword = await this.passwordHashingService.hash(
      command.newPassword,
    );

    const updated = user.changePassword(hashedPassword, user.id);

    const updateResult = await this.userRepository.update(updated);

    if (!updateResult.ok) return err(updateResult.error);

    // Log the user out everywhere — anyone holding an old session loses it
    const sessionsResult = await this.sessionRepository.findAllByUserId(
      user.id,
    );
    if (sessionsResult.ok) {
      await this.sessionCacheService.removeMany(
        sessionsResult.value.map((s) => s.id),
      );
    }

    const deleteResult = await this.sessionRepository.deleteAllByUserId(
      user.id,
    );

    if (!deleteResult.ok) return err(deleteResult.error);

    await this.logPasswordResetAudit(updated);

    return ok({ message: 'success' });
  }

  private async logPasswordResetAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: user.id,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_RESET,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) reset their password`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_RESET,
      payload,
    );
  }
}
