import { InjectQueue } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  ITimeoffRepository,
  IUserRepository,
  ok,
  Result,
  RegisterTimeOffUseCase,
  Timeoff,
  UnauthorizedError,
  CreateTimeoffCommand,
} from '@pikslots/domain';
import type {
  AuditLogJobDataShape,
  TimeOffRepository,
  UserRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { resolveTargetAccess } from 'src/modules/user/internal/resolve.target.access';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';
import { v7 as uuidv7 } from 'uuid';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not create timeoff : unauthorized!!!',
  timestamp: new Date(),
};
export class RegisterTimeOffUseCaseImpl implements RegisterTimeOffUseCase {
  constructor(
    @Inject(ITimeoffRepository)
    private readonly timeoffRepository: TimeOffRepository,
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
    command: CreateTimeoffCommand,
  ): Promise<Result<Timeoff, UnauthorizedError | InfrastructureError>> {
    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      command.userId,
    );
    if (!access.ok) return err(access.error);

    // the time off must belong to the target user's own business, whatever the request says
    if (
      !access.value ||
      access.value.targetBusinessId !== command.businessId ||
      !Timeoff.canCreateTimeoff(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const timeoff = Timeoff.create({
      id: uuidv7(),
      title: command.title,
      userId: command.userId,
      businessId: command.businessId,
      startDateTime: command.startDateTime,
      endDateTime: command.endDateTime,
      timeZone: command.timeZone,
      allDay: command.allDay,
      recurrence: command.recurrence,
      createdBy: this.securityContext.userId,
      updatedBy: this.securityContext.userId,
    });

    const saved = await this.timeoffRepository.save(timeoff);

    if (!saved.ok) return err(saved.error);

    await this.logTimeoffCreatedAudit(timeoff);

    return ok(timeoff);
  }

  private async logTimeoffCreatedAudit(timeoff: Timeoff): Promise<void> {
    const payload: AuditLogJobDataShape = {
      businessId: timeoff.businessId,
      userId: this.securityContext.userId,
      userType: 'user',
      action: PIKSLOT_EVENTS.AUDIT_LOG.TIMEOFF_CREATED,
      description: `Timeoff '${timeoff.title}' was created`,
      entityType: 'timeoff',
      entityId: timeoff.id,
      occurredAt: new Date().toISOString(),
    };

    await this.auditLogQueue.add(
      PIKSLOT_EVENTS.AUDIT_LOG.TIMEOFF_CREATED,
      payload,
    );
  }
}
