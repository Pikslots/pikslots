import type { InfrastructureError, Result } from '../../shared';
import type { IncorrectPasswordError, PasswordUnchangedError, UserNotFoundError } from '../errors';

export interface ChangePasswordCommand {
  userId: string;
  currentSessionId: string; // Stays signed in. Every other session of the user ends.
  currentPassword: string;
  newPassword: string;
}

export const IChangePasswordUseCase = Symbol('IChangePasswordUseCase');

export interface ChangePasswordUseCase {
  execute(
    command: ChangePasswordCommand,
  ): Promise<
    Result<
      { message: 'success' },
      IncorrectPasswordError | PasswordUnchangedError | UserNotFoundError | InfrastructureError
    >
  >;
}
