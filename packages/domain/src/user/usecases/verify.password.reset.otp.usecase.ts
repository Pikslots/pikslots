import type { InfrastructureError, Result } from '../../shared';
import type { InvalidOtpError, TooManyOtpAttemptsError } from '../errors';

export interface VerifyPasswordResetOtpCommand {
  email: string;
  otp: string;
}

export const IVerifyPasswordResetOtpUseCase = Symbol('IVerifyPasswordResetOtpUseCase');

export interface VerifyPasswordResetOtpUseCase {
  execute(
    command: VerifyPasswordResetOtpCommand,
  ): Promise<
    Result<{ resetToken: string }, InvalidOtpError | TooManyOtpAttemptsError | InfrastructureError>
  >;
}
