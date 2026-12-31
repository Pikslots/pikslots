import { Inject, Injectable } from '@nestjs/common';
import {
  ISessionRepository,
  LogoutUserUseCase,
  InfrastructureError,
  Result,
  SessionNotFound,
} from '@pikslots/domain';
import type { LogoutUserCommand, SessionRepository } from '@pikslots/domain';
import { hashSessionToken } from '../../../shared/security/session.token';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';

@Injectable()
export class LogoutUserUseCaseImpl implements LogoutUserUseCase {
  constructor(
    @Inject(ISessionRepository)
    private readonly sessionRepository: SessionRepository,
    private readonly sessionCacheService: SessionCacheService,
  ) {}

  async execute(
    command: LogoutUserCommand,
  ): Promise<Result<void, SessionNotFound | InfrastructureError>> {
    const session = await this.sessionRepository.findByTokenHash(
      hashSessionToken(command.sessionToken),
    );

    // The cache is what signs requests in, so it is cleared whatever the database says
    await this.sessionCacheService.removeByToken(command.sessionToken);

    if (!session.ok) return session;

    return this.sessionRepository.delete(session.value.id);
  }
}
