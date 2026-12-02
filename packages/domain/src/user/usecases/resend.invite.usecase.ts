import type { InfrastructureError, Result } from '../../shared';
import type {
  InviteAlreadyAcceptedError,
  InviteNotExpiredError,
  UserManagementNotAuthorizedError,
  UserNoAccessError,
  UserNotFoundError,
} from '../errors';

export interface ResendInviteCommand {
  userId: string; // the invited user to send a fresh invite link to
}

export const IResendInviteUseCase = Symbol('IResendInviteUseCase');

export interface ResendInviteUseCase {
  execute(
    command: ResendInviteCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | UserNoAccessError
      | InviteAlreadyAcceptedError
      | InviteNotExpiredError
      | InfrastructureError
    >
  >;
}
