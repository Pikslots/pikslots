import type { InfrastructureError, Result } from '../../shared';

export interface RequestPasswordResetOtpCommand {
  email: string;
}

export const IRequestPasswordResetOtpUseCase = Symbol('IRequestPasswordResetOtpUseCase');

/**
 * Always succeeds for unknown / non-active emails so the endpoint can't be used
 * to discover which emails are registered.
 */
export interface RequestPasswordResetOtpUseCase {
  execute(
    command: RequestPasswordResetOtpCommand,
  ): Promise<Result<{ message: 'success' }, InfrastructureError>>;
}
