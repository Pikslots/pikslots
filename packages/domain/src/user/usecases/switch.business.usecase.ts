import type { BusinessNotFoundError } from '../../business/errors';
import type { SessionNotFound } from '../../session/errors';
import type { Session } from '../../session/session.entity';
import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { UserNotFoundError } from '../errors';

export interface SwitchBusinessCommand {
  sessionToken: string; // The value of the caller's `jid` cookie.
  businessId: string;
}

export type SwitchBusinessError =
  | SessionNotFound
  | UserNotFoundError
  | BusinessNotFoundError
  | UnauthorizedError
  | InfrastructureError;

export const ISwitchBusinessUseCase = Symbol('ISwitchBusinessUseCase');

export interface SwitchBusinessResult {
  session: Session;
  sessionToken: string; // The value for the new `jid` cookie.
}

export interface SwitchBusinessUseCase {
  execute(
    command: SwitchBusinessCommand,
  ): Promise<Result<SwitchBusinessResult, SwitchBusinessError>>;
}
