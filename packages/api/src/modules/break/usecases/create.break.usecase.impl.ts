import { Inject, Injectable } from '@nestjs/common';
import {
  Break,
  BreakConflictError,
  type BreakRepository,
  CreateBreakCommand,
  CreateBreakUseCase,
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
import { v7 as uuidv7 } from 'uuid';
import { validationError } from '../../../shared/utils/validation.error';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot create break: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class CreateBreakUseCaseImpl implements CreateBreakUseCase {
  constructor(
    @Inject(IBreakRepository)
    private readonly breakRepository: BreakRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: CreateBreakCommand,
  ): Promise<
    Result<
      Break,
      | BreakConflictError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      command.userId,
    );
    if (!access.ok) return err(access.error);

    // the break must belong to the target user's own business, whatever the request says
    if (
      !access.value ||
      access.value.targetBusinessId !== command.businessId ||
      !Break.canCreateBreak(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    const timeProblem = timeOfDayRangeProblem(
      command.startTime,
      command.endTime,
    );
    if (timeProblem) return err(validationError(timeProblem));

    const conflict = await this.breakRepository.hasConflict(
      command.userId,
      command.day,
      command.startTime,
      command.endTime,
    );

    if (!conflict.ok) return err(conflict.error);

    if (conflict.value) {
      return err<BreakConflictError>({
        kind: 'break_conflict',
        day: command.day,
        startTime: command.startTime,
        endTime: command.endTime,
        message: 'A break already exists for this time slot',
        timestamp: new Date(),
      });
    }

    const breakEntity = Break.create({
      id: uuidv7(),
      day: command.day,
      startTime: command.startTime,
      endTime: command.endTime,
      userId: command.userId,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const saved = await this.breakRepository.save(breakEntity);

    if (!saved.ok) return err(saved.error);

    return ok(breakEntity);
  }
}
