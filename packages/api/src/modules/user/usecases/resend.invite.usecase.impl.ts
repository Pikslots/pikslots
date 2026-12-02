import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IBusinessRepository,
  IUserRepository,
  InfrastructureError,
  Result,
  err,
  ok,
  User,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  BusinessRepository,
  InviteAlreadyAcceptedError,
  InviteNotExpiredError,
  ResendInviteCommand,
  ResendInviteUseCase,
  UserManagementNotAuthorizedError,
  UserNoAccessError,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { Queue } from 'bullmq';
import { Env } from 'src/shared/config/env';
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { JwtInviteService } from 'src/shared/security/jwt/jwt.invite.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';

const EMAIL_FAILED_ERROR = (): InfrastructureError => ({
  kind: 'infrastructure',
  message: 'Failed to send invite email. Please try again.',
  timestamp: new Date(),
  cause: 'Failed to send invite email',
});

@Injectable()
export class ResendInviteUseCaseImpl implements ResendInviteUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly securityContext: SecurityContext,
    private readonly emailService: PikslotEmailService,
    private readonly jwtInviteService: JwtInviteService,
    private readonly configService: ConfigService<Env, true>,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: ResendInviteCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | UserNoAccessError
      | InviteAlreadyAcceptedError
      | InviteNotExpiredError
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
        message: `You are not allowed to resend an invite to this user. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    // No Access users can't log in, so they never get an invite email
    if (target.role === 'No Access') {
      return err<UserNoAccessError>({
        kind: 'user_no_access',
        message: 'No Access users cannot be sent an invite',
        timestamp: new Date(),
      });
    }

    if (target.status !== 'invited') {
      return err<InviteAlreadyAcceptedError>({
        kind: 'invite_already_accepted',
        status: target.status,
        message: 'This invite has already been accepted.',
        timestamp: new Date(),
      });
    }

    // invitedAt is null for users invited before it was tracked — treat their link as expired
    if (
      target.invitedAt &&
      !this.jwtInviteService.isInviteExpired(target.invitedAt)
    ) {
      return err<InviteNotExpiredError>({
        kind: 'invite_not_expired',
        message:
          'The current invite link has not expired yet. You can resend it once it expires.',
        timestamp: new Date(),
      });
    }

    const sent = await this.sendInviteEmail(target);
    if (!sent.ok) return sent;

    const reinvited = target.resendInvite(this.securityContext.userId);
    const updateResult = await this.userRepository.update(reinvited);
    if (!updateResult.ok) return err(updateResult.error as InfrastructureError);

    await this.logInviteResentAudit(reinvited);

    return ok({ message: 'success' });
  }

  private async sendInviteEmail(
    user: User,
  ): Promise<Result<void, InfrastructureError>> {
    const acceptUrl = this.buildInviteUrl(user.id, user.businessId);

    if (user.role === 'Business Owner') {
      const result = await this.emailService.sendEmail({
        to: user.email,
        subject: 'Welcome to Pikslots',
        template: 'welcome',
        context: {
          firstName: user.name.firstName,
          email: user.email,
          role: user.role,
          acceptUrl,
        },
      });

      return result.ok ? ok(undefined) : err(EMAIL_FAILED_ERROR());
    }

    const businessResult = await this.businessRepository.findById(
      user.businessId,
    );
    if (!businessResult.ok)
      return err(businessResult.error as InfrastructureError);
    if (!businessResult.value) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: `Business not found against ${user.businessId}`,
        timestamp: new Date(),
        cause: 'Invited user references a missing business',
      });
    }

    const result = await this.emailService.sendEmail({
      to: user.email,
      subject: 'Welcome to Pikslots',
      template: 'user-invite',
      context: {
        firstName: user.name.firstName,
        businessName: businessResult.value.name,
        acceptUrl,
      },
    });

    return result.ok ? ok(undefined) : err(EMAIL_FAILED_ERROR());
  }

  private async logInviteResentAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: this.securityContext.userId,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_RESENT,
      description: `Invite was resent to ${user.name.firstName} ${user.name.lastName} (${user.email})`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_INVITE_RESENT,
      payload,
    );
  }

  private buildInviteUrl(userId: string, businessId: string): string {
    const token = this.jwtInviteService.signInviteToken<InviteJwtPayload>({
      userId,
      businessId,
    });

    const frontendUrl = this.configService.getOrThrow('FRONTEND_PUBLIC_URL', {
      infer: true,
    });
    return `${frontendUrl}/user-invite?jid=${token}`;
  }
}
