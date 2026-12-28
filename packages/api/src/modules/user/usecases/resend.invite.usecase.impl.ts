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
  BusinessRepository,
  InviteAlreadyAcceptedError,
  ResendInviteCommand,
  ResendInviteUseCase,
  UserManagementNotAuthorizedError,
  UserNoAccessError,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { v7 as uuidv7 } from 'uuid';
import { OtpService } from 'src/shared/cache/otp/otp.service';
import { Env } from 'src/shared/config/env';
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { JwtInviteService } from 'src/shared/security/jwt/jwt.invite.service';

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
    private readonly otpService: OtpService,
    private readonly configService: ConfigService<Env, true>,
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

    // A new link id makes every link sent before it stop working. Save it before
    // emailing, so a link that reaches the inbox is always one the API accepts.
    const reinvited = target.resendInvite(
      uuidv7(),
      this.securityContext.userId,
    );
    const updateResult = await this.userRepository.update(reinvited);
    if (!updateResult.ok) return err(updateResult.error as InfrastructureError);

    // A code requested through an older link must not finish the invite either
    await this.otpService.delete(`invite:otp:${reinvited.id}`);

    const sent = await this.sendInviteEmail(reinvited);
    if (!sent.ok) return sent;

    return ok({ message: 'success' });
  }

  private async sendInviteEmail(
    user: User,
  ): Promise<Result<void, InfrastructureError>> {
    const acceptUrl = this.buildInviteUrl(user);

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

  private buildInviteUrl(user: User): string {
    const token = this.jwtInviteService.signInviteToken<InviteJwtPayload>({
      userId: user.id,
      businessId: user.businessId,
      jti: user.inviteTokenId ?? undefined,
    });

    const frontendUrl = this.configService.getOrThrow('FRONTEND_PUBLIC_URL', {
      infer: true,
    });
    return `${frontendUrl}/user-invite?jid=${token}`;
  }
}
