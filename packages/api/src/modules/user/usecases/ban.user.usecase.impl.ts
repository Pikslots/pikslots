import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  ISessionRepository,
  IUserRepository,
  InfrastructureError,
  Result,
  User,
  err,
  ok,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  BanUserCommand,
  BanUserUseCase,
  SessionRepository,
  UserManagementNotAuthorizedError,
  UserNotFoundError,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { SessionCacheService } from 'src/shared/cache/session/session.cache.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';

@Injectable()
export class BanUserUseCaseImpl implements BanUserUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly securityContext: SecurityContext,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: BanUserCommand,
  ): Promise<
    Result<
      User,
      UserNotFoundError | UserManagementNotAuthorizedError | InfrastructureError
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
        message: `You are not allowed to ban this user. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    const banned = target.suspend({
      reason: command.reason?.trim() || null,
      suspendedBy: this.securityContext.userId,
    });

    const updateResult = await this.userRepository.update(banned);
    if (!updateResult.ok) return err(updateResult.error);

    // Log the user out everywhere — the session middleware only checks the cache
    const sessionsResult = await this.sessionRepository.findAllByUserId(
      banned.id,
    );
    if (sessionsResult.ok) {
      await this.sessionCacheService.removeMany(
        sessionsResult.value.map((s) => s.id),
      );
    }

    const deleteResult = await this.sessionRepository.deleteAllByUserId(
      banned.id,
    );
    if (!deleteResult.ok) return err(deleteResult.error);

    await this.logUserBannedAudit(banned);

    return ok(banned);
  }

  private async logUserBannedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: this.securityContext.userId,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_BANNED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) was banned${user.suspendedReason ? `: ${user.suspendedReason}` : ''}`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(PIKSLOT_EVENTS.AUDIT_LOG.USER_BANNED, payload);
  }
}
