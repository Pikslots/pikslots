import type { InfrastructureError, Result } from '../../shared';
import type { SessionNotFound } from '../errors';
import type { Session } from '../session.entity';

export interface SessionRepository {
  save(session: Session): Promise<Result<void, InfrastructureError>>;
  findById(id: string): Promise<Result<Session, SessionNotFound | InfrastructureError>>;
  findByTokenHash(
    tokenHash: string,
  ): Promise<Result<Session, SessionNotFound | InfrastructureError>>;
  findAllByUserId(userId: string): Promise<Result<Session[], InfrastructureError>>;
  delete(id: string): Promise<Result<void, SessionNotFound | InfrastructureError>>;
  deleteAllByUserId(userId: string): Promise<Result<void, InfrastructureError>>;
  /** Deletes every session of the user except `keepSessionId`. */
  deleteOthersByUserId(
    userId: string,
    keepSessionId: string,
  ): Promise<Result<void, InfrastructureError>>;
}

export const ISessionRepository = Symbol('ISessionRepository');
