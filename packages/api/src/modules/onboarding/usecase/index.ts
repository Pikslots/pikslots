import { Provider } from '@nestjs/common';
import {
  GetOnBoardingStatusUseCase,
  ICompleteOnBoardingUseCase,
  IVerifyOnboardingKeyUseCase,
} from '@pikslots/domain';
import { CompleteOnboardingUseCaseImpl } from './complete.onboarding.usecase.impl';
import { GetOnboardingStatusUseCaseImpl } from './get.onboarding.status.usecase.impl';
import { VerifyOnboardingKeyUseCaseImpl } from './verify.onboarding.key.usecase.impl';

export const ONBOARDING_USECASES: Provider[] = [
  {
    useClass: CompleteOnboardingUseCaseImpl,
    provide: ICompleteOnBoardingUseCase,
  },
  {
    useClass: GetOnboardingStatusUseCaseImpl,
    provide: GetOnBoardingStatusUseCase,
  },
  {
    useClass: VerifyOnboardingKeyUseCaseImpl,
    provide: IVerifyOnboardingKeyUseCase,
  },
];
