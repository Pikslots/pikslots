import type {
  InvalidOnboardingKeyError,
  OnboardingAlreadyCompleteError,
} from '@pikslots/domain';

export function onboardingAlreadyComplete(): OnboardingAlreadyCompleteError {
  return {
    kind: 'onboarding_already_complete',
    message: 'This Pikslots install is already set up',
    timestamp: new Date(),
  };
}

export function invalidOnboardingKey(): InvalidOnboardingKeyError {
  return {
    kind: 'invalid_onboarding_key',
    message: 'The onboarding key is not valid',
    field: 'onboardingKey',
    timestamp: new Date(),
  };
}
