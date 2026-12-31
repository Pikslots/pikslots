import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  GetCurrentSessionUseCase,
  InfrastructureError,
  ISessionRepository,
  ok,
  Result,
  Session,
  SessionNotFound,
} from '@pikslots/domain';
import type { SessionRepository } from '@pikslots/domain';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { hashSessionToken } from '../../../shared/security/session.token';

const SESSION_NOT_FOUND = (): SessionNotFound => ({
  kind: 'session_not_found',
  message: 'failed to find session',
  by: 'token',
  value: null,
  timestamp: new Date(),
});

@Injectable()
export class GetCurrentSessionUseCaseImpl implements GetCurrentSessionUseCase {
  constructor(
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
  ) {}

  async execute(
    sessionToken: string,
  ): Promise<Result<Session, SessionNotFound | InfrastructureError>> {
    const cached = await this.sessionCacheService.getByToken(sessionToken);

    if (cached) return ok(cached);

    const found = await this.sessionRepository.findByTokenHash(
      hashSessionToken(sessionToken),
    );

    if (!found.ok) return err(found.error);

    if (found.value.isExpired()) return err(SESSION_NOT_FOUND());

    await this.sessionCacheService.save(found.value);

    return ok(found.value);
  }
}
