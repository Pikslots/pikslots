import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  InviteUserCommand,
  InviteUserUseCase,
  InviterNotAuthorizedError,
  IUserRepository,
  ok,
  Result,
  User,
  UserAlreadyExistsError,
} from '@pikslots/domain';
import type { BusinessRepository, UserRepository } from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { Queue } from 'bullmq';
import { Env } from '../../../shared/config/env';
import { EMAIL_JOBS } from '../../../shared/queue/jobs';
import type { EmailSendJobData } from '../../../shared/queue/jobs';
import { EMAIL_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { JwtInviteService } from '../../../shared/security/jwt/jwt.invite.service';
import { v7 as uuidv7 } from 'uuid';

@Injectable()
export class InviteUserUsecaseImpl implements InviteUserUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(EMAIL_QUEUE)
    private readonly emailQueue: Queue<
      EmailSendJobData,
      void,
      typeof EMAIL_JOBS.SEND
    >,
    private readonly jwtInviteService: JwtInviteService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async execute(
    command: InviteUserCommand,
  ): Promise<
    Result<
      { message: 'success'; id: string },
      | UserAlreadyExistsError
      | InviterNotAuthorizedError
      | BusinessNotFoundError
      | InfrastructureError
    >
  > {
    const inviterRole = this.securityContext.role;

    if (!User.canInviteRole(inviterRole, command.role))
      return err<InviterNotAuthorizedError>({
        kind: 'inviter_not_authorized',
        message: `Role '${inviterRole}' is not allowed to invite users with role '${command.role}'`,
        inviterRole: this.securityContext.role,
        attemptedRole: command.role,
        timestamp: new Date(),
      });

    // Only a Platform Owner works across businesses. Everyone else invites into their own.
    if (
      !User.canSwitchBusiness(inviterRole) &&
      command.businessId !== this.securityContext.businessId
    )
      return err<InviterNotAuthorizedError>({
        kind: 'inviter_not_authorized',
        message: 'You can only invite users into your own business',
        inviterRole,
        attemptedRole: command.role,
        timestamp: new Date(),
      });

    const businessResult = await this.businessRepository.findById(
      command.businessId,
    );

    if (!businessResult.ok) return err(businessResult.error);

    const business = businessResult.value;

    if (!business)
      return err<BusinessNotFoundError>({
        kind: 'business_not_found',
        by: 'id',
        value: command.businessId,
        message: `Business not found against ${command.businessId}`,
        timestamp: new Date(),
      });

    const emailExists = await this.userRepository.existsByEmail(command.email);

    if (!emailExists.ok) return err(emailExists.error);

    if (emailExists.value) {
      return err<UserAlreadyExistsError>({
        kind: 'user_already_exists',
        message: 'A user with this email already exists',
        field: 'email',
        timestamp: new Date(),
      });
    }

    const usernameExists = await this.userRepository.existsByUsername(
      command.username,
    );

    if (!usernameExists.ok) return err(usernameExists.error);

    if (usernameExists.value) {
      return err<UserAlreadyExistsError>({
        kind: 'user_already_exists',
        message: 'A user with this username already exists',
        field: 'username',
        timestamp: new Date(),
      });
    }

    const user: User = User.create({
      id: uuidv7(),
      username: command.username,
      password: '', // set by the user when accepting the invite
      name: command.name,
      email: command.email,
      phone: command.phone,
      role: command.role,
      businessId: business.id,
      bookingUrl: '', // contruct the booking url later
      inviteTokenId: uuidv7(), // put in the invite link as its jti
      createdBy: this.securityContext.userId, // the id of the logged in user acting as inviter
    });

    const saved = await this.userRepository.save(user);

    if (!saved.ok) return err(saved.error);

    // No Access users can't log in, so they never get an invite email.
    // The email is queued: the member is saved, and "Resend invite" covers a
    // send that fails after its retries.
    if (user.role === 'Business Owner') {
      await this.emailQueue.add(EMAIL_JOBS.SEND, {
        to: user.email,
        subject: 'Welcome to Pikslots',
        template: 'welcome',
        context: {
          firstName: user.name.firstName,
          email: user.email,
          role: user.role,
          acceptUrl: this.buildInviteUrl(user, business.id),
          expiresIn: this.jwtInviteService.inviteLifetimeText(),
        },
      });
    } else if (
      user.role === 'Enhanced' ||
      user.role === 'Admin' ||
      user.role === 'Standard'
    ) {
      await this.emailQueue.add(EMAIL_JOBS.SEND, {
        to: user.email,
        subject: 'Welcome to Pikslots',
        template: 'user-invite',
        context: {
          firstName: user.name.firstName,
          businessName: business.name, // the stored name, never one from the request
          acceptUrl: this.buildInviteUrl(user, business.id),
          expiresIn: this.jwtInviteService.inviteLifetimeText(),
        },
      });
    }

    return ok({ message: 'success', id: user.id });
  }

  private buildInviteUrl(user: User, businessId: string): string {
    const token = this.jwtInviteService.signInviteToken<InviteJwtPayload>({
      userId: user.id,
      businessId,
      jti: user.inviteTokenId ?? undefined,
    });

    const frontendUrl = this.configService.getOrThrow('FRONTEND_PUBLIC_URL', {
      infer: true,
    });
    return `${frontendUrl}/user-invite?jid=${token}`;
  }
}
