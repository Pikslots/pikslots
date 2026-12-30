import type { InfrastructureError, Result } from '../../shared';
import type { SessionNotFound } from '../../session/errors';

export interface LogoutUserCommand {
  sessionToken: string; // The value of the caller's `jid` cookie.
}

export const ILogoutUserUseCase = Symbol('ILogoutUserUseCase');

export interface LogoutUserUseCase {
  execute(command: LogoutUserCommand): Promise<Result<void, SessionNotFound | InfrastructureError>>;
}
