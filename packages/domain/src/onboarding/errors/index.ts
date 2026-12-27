import type { ErrorShape } from '../../shared';

/**
 * A Platform Owner already exists, so onboarding cannot create another one.
 * @example { kind: 'platform_owner_already_exist', message: 'A platform owner is already registered', field : email | username timestamp }
 */
export type PlatformOwnerAlreadyExist = ErrorShape & {
  kind: 'platform_owner_already_exist';
  message: 'A platform owner is already registered';
  field: 'email' | 'username';
};

/**
 * A business Owner already exists, so onboarding cannot create another one.
 * @example { kind: 'business', message: 'A business owner is already registered', field : email | username timestamp }
 */

export type businessOwnerAlreadyExist = ErrorShape & {
  kind: 'business_owner_already_exist';
  message: 'A business owner is aready registered';
  field: 'email' | 'username';
};

/**
 * A platform owner already exists, so the install is set up and onboarding is closed for good.
 * @example { kind: 'onboarding_already_complete', message: 'This Pikslots install is already set up', timestamp }
 */
export type OnboardingAlreadyCompleteError = ErrorShape & {
  kind: 'onboarding_already_complete';
  message: 'This Pikslots install is already set up';
};

/**
 * The onboarding key is missing or doesn't match the one the API printed when it started.
 * @example { kind: 'invalid_onboarding_key', message: 'The onboarding key is not valid', field: 'onboardingKey', timestamp }
 */
export type InvalidOnboardingKeyError = ErrorShape & {
  kind: 'invalid_onboarding_key';
  message: 'The onboarding key is not valid';
  field: 'onboardingKey';
};
