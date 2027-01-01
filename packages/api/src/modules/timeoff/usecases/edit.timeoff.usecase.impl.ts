import { Inject, Injectable } from '@nestjs/common';
import {
  EditTImeOffByIdUseCase,
  EditTimeoffCommand,
  err,
  InfrastructureError,
  ITimeoffRepository,
  IUserRepository,
  ok,
  Result,
  Timeoff,
  TimeOffNotFound,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import type { TimeOffRepository, UserRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { validationError } from '../../../shared/utils/validation.error';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit timeoff : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class EditTimeoffByIdUseCaseImpl implements EditTImeOffByIdUseCase {
  constructor(
    @Inject(ITimeoffRepository)
    private readonly timeoffRepositoryImpl: TimeOffRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}
  async execute(
    command: EditTimeoffCommand,
  ): Promise<
    Result<
      void,
      | TimeOffNotFound
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const result = await this.timeoffRepositoryImpl.findById(command.id);

    if (!result.ok) return err(result.error);

    if (!result.value) {
      return err({
        kind: 'timeoff_not_found',
        message: `timeoff not found by id: ${command.id}`,
        timestamp: new Date(),
        by: 'id',
        value: command.id,
      });
    }

    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      result.value.userId,
    );
    if (!access.ok) return err(access.error);

    if (
      !access.value ||
      !Timeoff.canUpdateTimeoff(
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

    const updated = result.value.update({
      title: command.title,
      startDateTime: command.startDateTime,
      endDateTime: command.endDateTime,
      recurrence: command.recurrence,
      allDay: command.allDay,
      timeZone: command.timeZone,
      updatedBy: this.securityContext.userId,
      updatedAt: new Date(),
    });

    const saved = await this.timeoffRepositoryImpl.update(updated);

    if (!saved.ok) return err(saved.error);

    return ok(saved.value);
  }
}
