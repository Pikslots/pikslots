import { HttpStatus } from '@nestjs/common';
import {
  type businessOwnerAlreadyExist,
  type BusinessAlreadyExistsError,
  type InfrastructureError,
  type InvalidOnboardingKeyError,
  type OnboardingAlreadyCompleteError,
  type PlatformOwnerAlreadyExist,
  type UserAlreadyExistsError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type OnboardingError =
  | OnboardingAlreadyCompleteError
  | InvalidOnboardingKeyError
  | PlatformOwnerAlreadyExist
  | businessOwnerAlreadyExist
  | BusinessAlreadyExistsError
  | UserAlreadyExistsError
  | InfrastructureError;

const onboardingErrorMap: Record<
  OnboardingError['kind'],
  (error: OnboardingError) => PikslotsBaseErrorResponse
> = {
  onboarding_already_complete: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  invalid_onboarding_key: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN), // not 401: the UI treats 401 as an expired session
  platform_owner_already_exist: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  business_owner_already_exist: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  business_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  user_already_exists: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapOnboardingError(
  error: OnboardingError,
): PikslotsBaseErrorResponse {
  return onboardingErrorMap[error.kind](error);
}
