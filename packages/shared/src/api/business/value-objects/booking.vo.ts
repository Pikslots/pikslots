import type { TimeUnit, WeekDay } from '../types';
import { timeValueInMinutes } from './notifications.vo';

export interface StandardContactField {
  enabled: boolean;
  required: boolean;
}

export type CustomContactFieldType = 'text' | 'textarea' | 'checkbox' | 'switch' | 'select';

export interface CustomContactField {
  label: string;
  enabled: boolean;
  required: boolean;
  type: CustomContactFieldType;
  /** Only for `'select'`, in display order. */
  options?: string[];
}

/** An answer saved on a booking, with a copy of the field's label and type at booking time. */
export interface CustomFieldAnswer {
  label: string;
  type: CustomContactFieldType;
  /** `"true"` / `"false"` for a checkbox or switch. */
  value: string;
}

export interface BookingPolicies {
  leadTime: { unit: TimeUnit; value: number };
  scheduleWindow: { unit: TimeUnit; value: number };
  cancellationPolicy: { unit: TimeUnit; value: number } | null;
  bookingPolicyText: string;
  showPolicyOnBookingPage: boolean;
}

// --- Policy limits. Mirrors @pikslots/domain's bookingPoliciesProblem ---

export const MAX_SCHEDULE_WINDOW_DAYS = 2 * 365;
export const MAX_CANCELLATION_NOTICE_DAYS = 2 * 365;

export type BookingPoliciesProblem =
  | 'not_whole_number' // a value below 0 or with a fraction
  | 'window_too_long' // the scheduling window reaches past MAX_SCHEDULE_WINDOW_DAYS
  | 'lead_not_shorter' // the lead time is as long as the window or longer: nothing could be booked
  | 'cancellation_too_long'; // the cancellation notice is over MAX_CANCELLATION_NOTICE_DAYS

/** What is wrong with these booking policies, or null when they can be saved. */
export function bookingPoliciesProblem(
  policies: Pick<BookingPolicies, 'leadTime' | 'scheduleWindow' | 'cancellationPolicy'>,
): BookingPoliciesProblem | null {
  const times = [policies.leadTime, policies.scheduleWindow, policies.cancellationPolicy];
  if (times.some((time) => time && (!Number.isInteger(time.value) || time.value < 0)))
    return 'not_whole_number';

  const windowMinutes = timeValueInMinutes(policies.scheduleWindow);
  if (windowMinutes > MAX_SCHEDULE_WINDOW_DAYS * 24 * 60) return 'window_too_long';
  if (timeValueInMinutes(policies.leadTime) >= windowMinutes) return 'lead_not_shorter';
  if (
    policies.cancellationPolicy &&
    timeValueInMinutes(policies.cancellationPolicy) > MAX_CANCELLATION_NOTICE_DAYS * 24 * 60
  )
    return 'cancellation_too_long';
  return null;
}

export interface BookingSetup {
  bookAppointmentSectionVisible: boolean;
  bookClassSectionVisible: boolean;
  aboutUsSectionVisible: boolean;
  ourTeamSectionVisible: boolean;
  servicesSectionVisible: boolean;
  classesSectionVisible: boolean;
  showFirstAvailable: boolean;
  skipTeamSelection: boolean;
  allowToBookMultipleServices: boolean;
  bypassTeamMemberSelection: boolean;
  customerLoginEnabled: boolean;
  customerLoginRequired: boolean;
  hidePikslotsBranding: boolean;
  accordionView: boolean;
  allowRescheduling: boolean;
  allowCancellations: boolean;
  showBookNewButton: boolean;
}

export interface BookingContactFields {
  name: StandardContactField;
  email: StandardContactField;
  phone: StandardContactField;
  address: StandardContactField;
  customFields: CustomContactField[];
}

export interface BookingCustomization {
  language: string;
  timeFormat: '12 hours' | '24 hours';
  weekStartsOn: WeekDay;
  showBookAnotherAppointmentButton: boolean;
  showServiceAndClassPrices: boolean;
  showServiceAndClassDuration: boolean;
  showBusinessHours: boolean;
  showLocalTime: boolean;
}

export interface BookingLabelOverrides {
  service: string;
  class: string;
  teamMember: string;
  city: string;
  state: string;
  postalCode: string;
  termsAndConditions: { label: string; link: string; requireTermsAcceptance: boolean };
  redirection: { label: string; link: string };
}
