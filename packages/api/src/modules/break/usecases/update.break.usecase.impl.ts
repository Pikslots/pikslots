import { Inject, Injectable } from '@nestjs/common';
import {
  Break,
  BreakConflictError,
  BreakNotFoundError,
  type BreakRepository,
  UpdateBreakCommand,
  UpdateBreakUseCase,
  err,
  IBreakRepository,
  IUserRepository,
  type UserRepository,
  InfrastructureError,
  ok,
  Result,
  UnauthorizedError,
  ValidationError,
  timeOfDayRangeProblem,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { validationError } from '../../../shared/utils/validation.error';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot update break: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class UpdateBreakUseCaseImpl implements UpdateBreakUseCase {
  constructor(
    @Inject(IBreakRepository)
    private readonly breakRepository: BreakRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateBreakCommand,
  ): Promise<
    Result<
      Break,
      | BreakNotFoundError
      | BreakConflictError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const found = await this.breakRepository.findById(command.id);
    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err<BreakNotFoundError>({
        kind: 'break_not_found',
        by: 'id',
        value: command.id,
        message: `Break not found by id: ${command.id}`,
        timestamp: new Date(),
      });
    }

    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      found.value.userId,
    );
    if (!access.ok) return err(access.error);

    if (
      !access.value ||
      !Break.canUpdateBreak(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    // a patch can send one side of the range: check the times the break will have
    const day = command.day ?? found.value.day;
    const startTime = command.startTime ?? found.value.startTime;
    const endTime = command.endTime ?? found.value.endTime;

    const timeProblem = timeOfDayRangeProblem(startTime, endTime);
    if (timeProblem) return err(validationError(timeProblem));

    const conflict = await this.breakRepository.hasConflict(
      found.value.userId,
      day,
      startTime,
      endTime,
      found.value.id, // the break's own current time is not a conflict
    );

    if (!conflict.ok) return err(conflict.error);

    if (conflict.value) {
      return err<BreakConflictError>({
        kind: 'break_conflict',
        day,
        startTime,
        endTime,
        message: 'A break already exists for this time slot',
        timestamp: new Date(),
      });
    }

    const updated = found.value.update({
      day,
      startTime,
      endTime,
      updatedBy: command.updatedBy,
    });

    const saved = await this.breakRepository.update(updated);

    if (!saved.ok) return err(saved.error);

    return ok(updated);
  }
}
