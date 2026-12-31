import { Inject, Injectable } from '@nestjs/common';
import { err, ok, IUserRepository } from '@pikslots/domain';
import type {
  InfrastructureError,
  InvalidOnboardingKeyError,
  OnboardingAlreadyCompleteError,
  Result,
  UserRepository,
  VerifyOnboardingKeyCommand,
  VerifyOnboardingKeyResult,
  VerifyOnboardingKeyUseCase,
} from '@pikslots/domain';
import { OnboardingKeyService } from '../../../shared/cache/onboarding-key/onboarding.key.service';
import {
  invalidOnboardingKey,
  onboardingAlreadyComplete,
} from '../errors/onboarding.errors';

/** The key screen before the onboarding form. Complete onboarding checks the key again. */
@Injectable()
export class VerifyOnboardingKeyUseCaseImpl implements VerifyOnboardingKeyUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly onboardingKeyService: OnboardingKeyService,
  ) {}

  async execute(
    command: VerifyOnboardingKeyCommand,
  ): Promise<
    Result<
      VerifyOnboardingKeyResult,
      | OnboardingAlreadyCompleteError
      | InvalidOnboardingKeyError
      | InfrastructureError
    >
  > {
    const platformOwners =
      await this.userRepository.findAllByRole('Platform Owner');
    if (!platformOwners.ok) return err(platformOwners.error);
    if (platformOwners.value.length > 0)
      return err(onboardingAlreadyComplete());

    if (!(await this.onboardingKeyService.matches(command.onboardingKey)))
      return err(invalidOnboardingKey());

    return ok({ valid: true });
  }
}
