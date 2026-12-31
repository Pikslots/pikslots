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
  AcceptInviteCommand,
  AcceptInviteUseCase,
  AuditLogJobDataShape,
  InviteAlreadyAcceptedError,
  InviteLinkReplacedError,
  InvalidOtpError,
  TooManyOtpAttemptsError,
  UnauthenticatedError,
  UserNotFoundError,
  UserRepository,
  ValidationError,
} from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { Queue } from 'bullmq';
import {
  INVITE_MAX_OTP_ATTEMPTS,
  InviteOtpCacheService,
} from '../../../shared/cache/invite/invite.otp.cache.service';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import { JwtInviteService } from '../../../shared/security/jwt/jwt.invite.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from '../../../shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from '../../../shared/queue/jobs';

@Injectable()
export class AcceptInviteUseCaseImpl implements AcceptInviteUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly otpService: OtpService,
    private readonly inviteOtpCache: InviteOtpCacheService,
    private readonly passwordHashingService: PasswordHashingService,
    private readonly jwtInviteService: JwtInviteService,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: AcceptInviteCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UnauthenticatedError
      | ValidationError
      | UserNotFoundError
      | InviteAlreadyAcceptedError
      | InviteLinkReplacedError
      | InvalidOtpError
      | TooManyOtpAttemptsError
      | InfrastructureError
    >
  > {
    const tokenResult =
      this.jwtInviteService.verifyInviteToken<InviteJwtPayload>(command.token);
    if (!tokenResult.ok) return err(tokenResult.error);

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

    if (!user.isCurrentInvite(jti)) {
      return err<InviteLinkReplacedError>({
        kind: 'invite_link_replaced',
        message: 'This invite link has been replaced by a newer one.',
        timestamp: new Date(),
      });
    }

    const otpKey = this.inviteOtpCache.otpKey(userId);
    const otpValid = await this.otpService.verify(otpKey, command.otp);

    if (!otpValid) {
      const attempts = await this.inviteOtpCache.recordFailedAttempt(userId);

      if (attempts >= INVITE_MAX_OTP_ATTEMPTS) {
        await this.otpService.delete(otpKey);
        await this.inviteOtpCache.resetAttempts(userId);
        return err<TooManyOtpAttemptsError>({
          kind: 'too_many_otp_attempts',
          message: 'Too many incorrect attempts. Please request a new code.',
          timestamp: new Date(),
        });
      }

      return err<InvalidOtpError>({
        kind: 'invalid_otp',
        message: 'The code you entered is incorrect or has expired.',
        timestamp: new Date(),
      });
    }

    await this.inviteOtpCache.resetAttempts(userId);

    const hashedPassword = await this.passwordHashingService.hash(
      command.newPassword,
    );

    const activated = user.acceptInvite(hashedPassword, userId);

    const updateResult = await this.userRepository.update(activated);

    if (!updateResult.ok) return err(updateResult.error);

    await this.logInviteAcceptedAudit(activated);

    return ok({ message: 'success' });
  }

  private async logInviteAcceptedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: user.id,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_ACCEPTED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) accepted their invite`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_ACCEPTED,
      payload,
    );
  }
}
