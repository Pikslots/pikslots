import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  GetSessionsByUserIdUseCase,
  InfrastructureError,
  ISessionRepository,
  IUserRepository,
  Result,
  Session,
  UnauthorizedError,
} from '@pikslots/domain';
import type { SessionRepository, UserRepository } from '@pikslots/domain';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'You are not allowed to view sessions for this user',
  timestamp: new Date(),
};

@Injectable()
export class GetSessionsByUserIdUseCaseImpl implements GetSessionsByUserIdUseCase {
  constructor(
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    userId: string,
  ): Promise<Result<Session[], UnauthorizedError | InfrastructureError>> {
    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      userId,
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
      return err(UNAUTHORIZED_ERROR);
    }

    return this.sessionRepository.findAllByUserId(userId);
  }
}
