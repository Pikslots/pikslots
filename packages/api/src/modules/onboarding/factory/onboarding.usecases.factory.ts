import { Inject, Injectable } from '@nestjs/common';
import {
  GetOnBoardingStatusUseCase,
  ICompleteOnBoardingUseCase,
  IVerifyOnboardingKeyUseCase,
} from '@pikslots/domain';
import type {
  CompleteOnBoardingUseCase,
  VerifyOnboardingKeyUseCase,
} from '@pikslots/domain';

@Injectable()
export class OnboardingUseCaseFactory {
  @Inject(ICompleteOnBoardingUseCase)
  public readonly completeOnBoardingUseCase: CompleteOnBoardingUseCase;

  @Inject(GetOnBoardingStatusUseCase)
  public readonly getOnBoardingStatusUseCase: GetOnBoardingStatusUseCase;

  @Inject(IVerifyOnboardingKeyUseCase)
  public readonly verifyOnboardingKeyUseCase: VerifyOnboardingKeyUseCase;
}
