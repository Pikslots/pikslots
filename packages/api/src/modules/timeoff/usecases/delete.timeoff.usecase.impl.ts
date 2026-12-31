import { Inject } from '@nestjs/common';
import {
  DeleteTimeoffUseCase,
  err,
  InfrastructureError,
  ITimeoffRepository,
  IUserRepository,
  ok,
  Result,
  Timeoff,
  TimeOffNotFound,
  UnauthorizedError,
} from '@pikslots/domain';
import type { TimeOffRepository, UserRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete timeoff : unauthorized!!!',
  timestamp: new Date(),
};
export class DeleteTimeoffUseCaseImpl implements DeleteTimeoffUseCase {
  constructor(
    @Inject(ITimeoffRepository)
    private readonly timeoffRepository: TimeOffRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}
  async execute(
    id: string,
  ): Promise<
    Result<void, TimeOffNotFound | UnauthorizedError | InfrastructureError>
  > {
    const found = await this.timeoffRepository.findById(id);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err({
        kind: 'timeoff_not_found',
        message: `timeoff not found by id: ${id}`,
        timestamp: new Date(),
        by: 'id',
        value: id,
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
      !Timeoff.canDeleteTimeoff(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const deleteTimeoff = await this.timeoffRepository.delete(found.value.id);

    if (!deleteTimeoff.ok) return err(deleteTimeoff.error);

    return ok(deleteTimeoff.value);
  }
}
