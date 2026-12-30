import type { InfrastructureError, Result } from '../../shared';
import type { SessionNotFound } from '../errors';
import type { Session } from '../session.entity';

export const IGetCurrentSessionUseCase = Symbol('IGetCurrentSessionUseCase');

export interface GetCurrentSessionUseCase {
  execute(sessionToken: string): Promise<Result<Session, SessionNotFound | InfrastructureError>>; // sessionToken is the value of the `jid` cookie.
}
