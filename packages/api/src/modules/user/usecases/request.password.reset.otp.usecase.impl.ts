import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  IUserRepository,
  InfrastructureError,
  Result,
  err,
  ok,
  User,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  RequestPasswordResetOtpCommand,
  RequestPasswordResetOtpUseCase,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import {
  PASSWORD_RESET_OTP_EXPIRY_IN_MINS,
  PasswordResetCacheService,
} from '../../../shared/cache/password-reset/password.reset.cache.service';
import {
  AUDIT_LOG_QUEUE,
  EMAIL_QUEUE,
  PIKSLOT_EVENTS,
} from '../../../shared/queue/jobs/pikslot.events';
import { EMAIL_JOBS } from '../../../shared/queue/jobs';
import type {
  AuditLogJobName,
  EmailSendJobData,
} from '../../../shared/queue/jobs';

@Injectable()
export class RequestPasswordResetOtpUseCaseImpl implements RequestPasswordResetOtpUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly otpService: OtpService,
    private readonly passwordResetCache: PasswordResetCacheService,
    @InjectQueue(EMAIL_QUEUE)
    private readonly emailQueue: Queue<
      EmailSendJobData,
      void,
      typeof EMAIL_JOBS.SEND
    >,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: RequestPasswordResetOtpCommand,
  ): Promise<Result<{ message: 'success' }, InfrastructureError>> {
    const findResult = await this.userRepository.findByEmail(
      command.email.trim(),
    );

    if (!findResult.ok) {
      if (findResult.error.kind === 'user_not_found')
        return ok({ message: 'success' });
      return err(findResult.error);
    }

    const user = findResult.value;

    // Unknown, deleted or non-active accounts get the same response as a real
    // send, so this endpoint can't be used to enumerate registered emails.
    if (!user || user.isDeleted || user.status !== 'active') {
      return ok({ message: 'success' });
    }

    if (!(await this.passwordResetCache.tryStartCooldown(user.id))) {
      return ok({ message: 'success' });
    }

    const otp = await this.otpService.generate(
      this.passwordResetCache.otpKey(user.id),
    );
    await this.passwordResetCache.resetAttempts(user.id);

    // Queued, not sent here: waiting for the mail server would make a real
    // account answer slower than an unknown one, which tells them apart.
    await this.emailQueue.add(EMAIL_JOBS.SEND, {
      to: user.email,
      subject: 'Your Pikslots password reset code',
      template: 'otp',
      context: {
        firstName: user.name.firstName,
        otp,
        otpExpiryInMins: PASSWORD_RESET_OTP_EXPIRY_IN_MINS,
        intro: 'Use the code below to reset your Pikslots password.',
      },
    });

    await this.logPasswordResetRequestedAudit(user);

    return ok({ message: 'success' });
  }

  private async logPasswordResetRequestedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: user.id,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_RESET_REQUESTED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) requested a password reset code`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_RESET_REQUESTED,
      payload,
    );
  }
}
