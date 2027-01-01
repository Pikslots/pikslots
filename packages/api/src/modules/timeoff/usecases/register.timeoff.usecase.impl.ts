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
  ValidationError,
} from '@pikslots/domain';
import type { TimeOffRepository, UserRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { v7 as uuidv7 } from 'uuid';
import { validationError } from '../../../shared/utils/validation.error';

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
  ) {}
  async execute(
    command: CreateTimeoffCommand,
  ): Promise<
    Result<Timeoff, UnauthorizedError | ValidationError | InfrastructureError>
  > {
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

    const timeProblem = Timeoff.timeRangeProblem(
      command.startDateTime,
      command.endDateTime,
      command.allDay,
    );
    if (timeProblem) return err(validationError(timeProblem));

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

    return ok(timeoff);
  }
}
