import type { BusinessIndustry, BusinessAlreadyExistsError } from '../../business';
import type { FullName, InfrastructureError, Result } from '../../shared';
import type { UserAlreadyExistsError } from '../../user';
import type {
  businessOwnerAlreadyExist,
  InvalidOnboardingKeyError,
  OnboardingAlreadyCompleteError,
  PlatformOwnerAlreadyExist,
} from '../errors';

export interface OnboardingUserInput {
  username: string;
  password: string;
  name: FullName;
  email: string;
  phone?: string;
}

export interface OnboardingBusinessInput {
  slug: string;
  name: string;
  industry: BusinessIndustry;
  defaultTimeZone: string;
  language?: string;
}

export interface CompleteOnBoardingCommand {
  onboardingKey: string; // the key the API printed when it started; checked again here, not only on the key screen
  platformOwner: OnboardingUserInput; // always created as the Platform Owner
  business: OnboardingBusinessInput;
}

export const ICompleteOnBoardingUseCase = Symbol('ICompleteOnBoardingUseCase');

export interface CompleteOnBoardingUseCase {
  execute(
    command: CompleteOnBoardingCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | OnboardingAlreadyCompleteError
      | InvalidOnboardingKeyError
      | PlatformOwnerAlreadyExist
      | businessOwnerAlreadyExist
      | BusinessAlreadyExistsError
      | UserAlreadyExistsError
      | InfrastructureError
    >
  >;
}
