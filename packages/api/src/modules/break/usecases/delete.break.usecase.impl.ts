import { Inject, Injectable } from '@nestjs/common';
import {
  Break,
  BreakNotFoundError,
  type BreakRepository,
  DeleteBreakCommand,
  DeleteBreakUseCase,
  err,
  IBreakRepository,
  IUserRepository,
  type UserRepository,
  InfrastructureError,
  ok,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot delete break: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class DeleteBreakUseCaseImpl implements DeleteBreakUseCase {
  constructor(
    @Inject(IBreakRepository)
    private readonly breakRepository: BreakRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: DeleteBreakCommand,
  ): Promise<
    Result<void, BreakNotFoundError | UnauthorizedError | InfrastructureError>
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
      !Break.canDeleteBreak(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    await this.breakRepository.delete(command.id);
    return ok(undefined);
  }
}
