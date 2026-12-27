import type { InfrastructureError, Result } from '../../shared';
import type { InvalidOnboardingKeyError, OnboardingAlreadyCompleteError } from '../errors';

export interface VerifyOnboardingKeyCommand {
  onboardingKey: string; // as the API printed it; spaces, dashes and case are ignored
}

export interface VerifyOnboardingKeyResult {
  valid: true;
}

export const IVerifyOnboardingKeyUseCase = Symbol('IVerifyOnboardingKeyUseCase');

export interface VerifyOnboardingKeyUseCase {
  execute(
    command: VerifyOnboardingKeyCommand,
  ): Promise<
    Result<
      VerifyOnboardingKeyResult,
      OnboardingAlreadyCompleteError | InvalidOnboardingKeyError | InfrastructureError
    >
  >;
}
