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
  InviteAlreadyAcceptedError,
  InviteLinkReplacedError,
  RequestInviteOtpCommand,
  RequestInviteOtpUseCase,
  UnauthenticatedError,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { Queue } from 'bullmq';
import { InviteOtpCacheService } from '../../../shared/cache/invite/invite.otp.cache.service';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import { JwtInviteService } from '../../../shared/security/jwt/jwt.invite.service';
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

const INVALID_INVITE_LINK: UnauthenticatedError = {
  kind: 'unauthenticated',
  message: 'Invite link is not valid',
  timestamp: new Date(),
};

const INVITE_LINK_REPLACED_ERROR = (): InviteLinkReplacedError => ({
  kind: 'invite_link_replaced',
  message: 'This invite link has been replaced by a newer one.',
  timestamp: new Date(),
});

@Injectable()
export class RequestInviteOtpUseCaseImpl implements RequestInviteOtpUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly otpService: OtpService,
    private readonly inviteOtpCache: InviteOtpCacheService,
    @InjectQueue(EMAIL_QUEUE)
    private readonly emailQueue: Queue<
      EmailSendJobData,
      void,
      typeof EMAIL_JOBS.SEND
    >,
    private readonly jwtInviteService: JwtInviteService,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: RequestInviteOtpCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UnauthenticatedError
      | UserNotFoundError
      | InviteAlreadyAcceptedError
      | InviteLinkReplacedError
      | InfrastructureError
    >
  > {
    const tokenResult =
      this.jwtInviteService.verifyInviteToken<InviteJwtPayload>(command.token);

    if (!tokenResult.ok)
      return err(
        tokenResult.error.kind === 'unauthenticated'
          ? tokenResult.error // says why, e.g. "Invite link has expired", as accepting the invite does
          : INVALID_INVITE_LINK,
      );

    const { userId, jti } = tokenResult.value;

    const findResult = await this.userRepository.findById(userId);

    if (!findResult.ok) return err(findResult.error as InfrastructureError);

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

    if (user.status !== 'invited') {
      return err<InviteAlreadyAcceptedError>({
        kind: 'invite_already_accepted',
        status: user.status,
        message: 'This invite has already been accepted.',
        timestamp: new Date(),
      });
    }

    if (!user.isCurrentInvite(jti)) return err(INVITE_LINK_REPLACED_ERROR());

    const otp = await this.otpService.generate(
      this.inviteOtpCache.otpKey(userId),
    );
    await this.inviteOtpCache.resetAttempts(userId); // a new code starts with a clean count

    await this.emailQueue.add(EMAIL_JOBS.SEND, {
      to: user.email,
      subject: 'Your Pikslots verification code',
      template: 'otp',
      context: {
        firstName: user.name.firstName,
        otp,
        otpExpiryInMins: 5,
      },
    });

    await this.logInviteOtpRequestedAudit(user);

    return ok({ message: 'success' });
  }

  private async logInviteOtpRequestedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: user.id,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_OTP_REQUESTED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) requested an invite verification code`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_OTP_REQUESTED,
      payload,
    );
  }
}
