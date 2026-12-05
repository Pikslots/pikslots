import type { InfrastructureError, Result } from '../../shared';
import type { InvalidResetTokenError, UserNotFoundError } from '../errors';

export interface ResetPasswordCommand {
  resetToken: string;
  newPassword: string;
}

export const IResetPasswordUseCase = Symbol('IResetPasswordUseCase');

export interface ResetPasswordUseCase {
  execute(
    command: ResetPasswordCommand,
  ): Promise<
    Result<{ message: 'success' }, InvalidResetTokenError | UserNotFoundError | InfrastructureError>
  >;
}
