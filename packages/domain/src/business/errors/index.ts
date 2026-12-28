import type { ErrorShape } from '../../shared';

/** A business with the same slug or email already exists. @example { kind: 'business_already_exists', message: 'Slug already taken', timestamp, field: 'slug' } */
export type BusinessAlreadyExistsError = ErrorShape & {
  kind: 'business_already_exists';
  field: 'slug' | 'email';
};

/** No business was found for the given lookup value. @example { kind: 'business_not_found', message: 'Business not found by id', timestamp, by: 'id', value: 'f47ac10b-...' } */
export type BusinessNotFoundError = ErrorShape & {
  kind: 'business_not_found';
  by: 'id' | 'slug' | 'ownerId';
  value: string;
};

/** Business account has been suspended by an admin. Access should be blocked until the suspension is lifted. @example { kind: 'business_suspended', message: 'Business suspended: terms violation', timestamp, reason: 'terms violation' } */
export type BusinessSuspendedError = ErrorShape & {
  kind: 'business_suspended';
  reason: string | null;
};

/** Business exists but is not yet active (e.g. pending setup completion). @example { kind: 'business_inactive', message: 'Business is not active', timestamp, status: 'inactive' } */
export type BusinessInactiveError = ErrorShape & {
  kind: 'business_inactive';
  status: 'inactive' | 'pending_setup';
};

/** The custom contact fields sent to booking setup break a rule (empty or duplicate label, unknown type, a select without options). @example { kind: 'invalid_custom_contact_fields', message: 'Custom field "Size" needs at least one option', timestamp, label: 'Size', reason: 'missing_options' } */
export type InvalidCustomContactFieldsError = ErrorShape & {
  kind: 'invalid_custom_contact_fields';
  label: string;
  reason:
    | 'empty_label'
    | 'duplicate_label'
    | 'unknown_type'
    | 'missing_options'
    | 'empty_option'
    | 'duplicate_option';
};

export type RequiredContactFieldKey = 'firstName' | 'lastName' | 'email' | 'phone' | 'address';

/** A standard contact field required by the business's booking setup is missing on the public booking page. @example { kind: 'missing_required_contact_field', message: 'Phone is required', timestamp, field: 'phone' } */
export type MissingRequiredContactFieldError = ErrorShape & {
  kind: 'missing_required_contact_field';
  field: RequiredContactFieldKey;
};

/** A customer's answer to a custom contact field on the public booking page is missing or not allowed. @example { kind: 'invalid_custom_field_answer', message: '"Size" must be one of its options', timestamp, label: 'Size', reason: 'not_an_option' } */
export type InvalidCustomFieldAnswerError = ErrorShape & {
  kind: 'invalid_custom_field_answer';
  label: string;
  reason: 'required' | 'invalid_value' | 'not_an_option';
};

/** The booking page analytics settings break a rule: the website ID is not a UUID, or the tracker script is not https on a host the platform allows. @example { kind: 'invalid_analytics_settings', message: 'Script URL must be https on cloud.umami.is', timestamp, field: 'scriptUrl' } */
export type InvalidAnalyticsSettingsError = ErrorShape & {
  kind: 'invalid_analytics_settings';
  field: 'websiteId' | 'scriptUrl';
};
