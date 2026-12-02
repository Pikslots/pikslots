import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  IUserRepository,
  InfrastructureError,
  Result,
  User,
  err,
  ok,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  UnbanUserCommand,
  UnbanUserUseCase,
  UserManagementNotAuthorizedError,
  UserNotFoundError,
  UserNotSuspendedError,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from 'src/shared/security/context/security.context';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';

@Injectable()
export class UnbanUserUseCaseImpl implements UnbanUserUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    command: UnbanUserCommand,
  ): Promise<
    Result<
      User,
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | UserNotSuspendedError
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
        message: `You are not allowed to unban this user. Role: ${callerRole}`,
        timestamp: new Date(),
      });
    }

    if (target.status !== 'suspended') {
      return err<UserNotSuspendedError>({
        kind: 'user_not_suspended',
        status: target.status,
        message: 'This user is not banned',
        timestamp: new Date(),
      });
    }

    const unbanned = target.unsuspend(this.securityContext.userId);

    const updateResult = await this.userRepository.update(unbanned);
    if (!updateResult.ok) return err(updateResult.error);

    await this.logUserUnbannedAudit(unbanned);

    return ok(unbanned);
  }

  private async logUserUnbannedAudit(user: User): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: user.businessId,
      userId: this.securityContext.userId,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.USER_UNBANNED,
      description: `${user.name.firstName} ${user.name.lastName} (${user.email}) was unbanned`,
      entityType: 'user',
      entityId: user.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_UNBANNED,
      payload,
    );
  }
}
