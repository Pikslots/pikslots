import { Inject, Injectable } from '@nestjs/common';
import {
  DeleteSessionUseCase,
  err,
  InfrastructureError,
  ISessionRepository,
  IUserRepository,
  Result,
  Session,
  SessionNotFound,
  UnauthorizedError,
} from '@pikslots/domain';
import type { SessionRepository, UserRepository } from '@pikslots/domain';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'You are not allowed to delete this session',
  timestamp: new Date(),
};

@Injectable()
export class DeleteSessionUseCaseImpl implements DeleteSessionUseCase {
  constructor(
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly sessionCacheService: SessionCacheService,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<void, SessionNotFound | UnauthorizedError | InfrastructureError>
  > {
    const existing = await this.sessionRepository.findById(id);
    if (!existing.ok) return err(existing.error);

    // The role and business come from the session's user, not from the session row
    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      existing.value.userId,
    );
    if (!access.ok) return err(access.error);

    if (
      !access.value ||
      !Session.canRemoveSession(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    const result = await this.sessionRepository.delete(id);

    await this.sessionCacheService.remove(existing.value);

    return result;
  }
}
