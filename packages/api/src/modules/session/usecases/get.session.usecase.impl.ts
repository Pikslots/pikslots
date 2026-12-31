import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  GetSessionUseCase,
  InfrastructureError,
  ISessionRepository,
  IUserRepository,
  ok,
  Result,
  Session,
  SessionNotFound,
  UnauthorizedError,
} from '@pikslots/domain';
import type { SessionRepository, UserRepository } from '@pikslots/domain';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR = (): UnauthorizedError => ({
  kind: 'unauthorized',
  message: 'You are not allowed to view this session',
  timestamp: new Date(),
});

@Injectable()
export class GetSessionUseCaseImpl implements GetSessionUseCase {
  constructor(
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<Session, SessionNotFound | UnauthorizedError | InfrastructureError>
  > {
    const found = await this.sessionRepository.findById(id);

    if (!found.ok) return err(found.error);

    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      found.value.userId,
    );

    if (!access.ok) return err(access.error);

    if (
      !access.value ||
      !Session.canViewSessionsForUser(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR());
    }

    return ok(found.value);
  }
}
