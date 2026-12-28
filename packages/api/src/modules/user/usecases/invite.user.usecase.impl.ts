import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  err,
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
import type { UserRepository } from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { Env } from 'src/shared/config/env';
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { JwtInviteService } from 'src/shared/security/jwt/jwt.invite.service';
import { v7 as uuidv7 } from 'uuid';

@Injectable()
export class InviteUserUsecaseImpl implements InviteUserUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
    private readonly emailService: PikslotEmailService,
    private readonly jwtInviteService: JwtInviteService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async execute(
    command: InviteUserCommand,
  ): Promise<
    Result<
      { message: 'success'; id: string },
      UserAlreadyExistsError | InviterNotAuthorizedError | InfrastructureError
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
      businessId: command.businessId,
      bookingUrl: '', // contruct the booking url later
      inviteTokenId: uuidv7(), // put in the invite link as its jti
      createdBy: this.securityContext.userId, // the id of the logged in user acting as inviter
    });

    const saved = await this.userRepository.save(user);

    if (!saved.ok) return err(saved.error);

    // No Access users can't log in, so they never get an invite email
    if (command.businessId && user.role === 'Business Owner') {
      const result = await this.emailService.sendEmail({
        to: user.email,
        subject: 'Welcome to Pikslots',
        template: 'welcome',
        context: {
          firstName: user.name.firstName,
          email: user.email,
          role: user.role,
          acceptUrl: this.buildInviteUrl(user, command.businessId),
        },
      });

      if (!result.ok) throw new Error(result.error.message);
    } else if (
      command.businessId &&
      command.businessName &&
      (user.role === 'Enhanced' ||
        user.role === 'Admin' ||
        user.role === 'Standard')
    ) {
      const result = await this.emailService.sendEmail({
        to: user.email,
        subject: 'Welcome to Pikslots',
        template: 'user-invite',
        context: {
          firstName: user.name.firstName,
          businessName: command.businessName,
          acceptUrl: this.buildInviteUrl(user, command.businessId),
        },
      });

      if (!result.ok) throw new Error(result.error.message);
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
