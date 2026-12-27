import type { BusinessIndustry, SupportedLanguage } from '../business';

interface FullNameInput {
  firstName: string;
  lastName: string;
}

export interface OnboardingUserInput {
  username: string;
  password: string;
  name: FullNameInput;
  email: string;
  phone?: string;
}

export interface OnboardingBusinessInput {
  slug: string;
  name: string;
  industry: BusinessIndustry;
  defaultTimeZone: string;
  /** Starting language of both the app and the booking page; English when omitted */
  language?: SupportedLanguage;
}

// ____Onboarding Input __________________________________

export interface OnboardingCompleteInput {
  onboardingKey: string; // the key the API prints when it starts on an empty database
  platformOwner: OnboardingUserInput; // always created as the Platform Owner
  business: OnboardingBusinessInput;
}

export interface OnboardingVerifyKeyInput {
  onboardingKey: string; // spaces, dashes and case are ignored
}

// ________ Onboarding Response______________________________

export interface OnboardingVerifyKeyResponse {
  valid: true;
}

export interface OnboardingCompleteResponse {
  message: 'success';
}

export interface OnboardingStatusResponse {
  isOnboardingComplete: boolean;
}
