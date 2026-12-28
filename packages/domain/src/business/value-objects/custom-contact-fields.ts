import { err, ok } from '../../shared';
import type { Result } from '../../shared';
import type {
  InvalidCustomContactFieldsError,
  InvalidCustomFieldAnswerError,
  MissingRequiredContactFieldError,
  RequiredContactFieldKey,
} from '../errors';
import { CUSTOM_CONTACT_FIELD_TYPES } from './booking.vo';
import type {
  BookingContactFields,
  CustomContactField,
  CustomContactFieldType,
  CustomFieldAnswer,
} from './booking.vo';

/** How a checked checkbox or switch is stored in a booking's custom field answers. */
export const CUSTOM_FIELD_CHECKED = 'true';
/** How an unchecked checkbox or switch is stored in a booking's custom field answers. */
export const CUSTOM_FIELD_UNCHECKED = 'false';

function isFieldType(value: unknown): value is CustomContactFieldType {
  return (CUSTOM_CONTACT_FIELD_TYPES as readonly unknown[]).includes(value);
}

function isToggle(type: CustomContactFieldType): boolean {
  return type === 'checkbox' || type === 'switch';
}

/**
 * Fills in what older stored contact fields lack: a custom field saved before
 * field types existed is a text input, and only a select keeps its options.
 */
export function normalizeContactFields(fields: BookingContactFields): BookingContactFields {
  return {
    ...fields,
    customFields: (fields.customFields ?? []).map((field) => {
      const type = isFieldType(field.type) ? field.type : 'text';
      return {
        label: field.label,
        enabled: field.enabled,
        required: field.required,
        type,
        ...(type === 'select' ? { options: [...(field.options ?? [])] } : {}),
      };
    }),
  };
}

const invalidField = (
  label: string,
  reason: InvalidCustomContactFieldsError['reason'],
  message: string,
): InvalidCustomContactFieldsError => ({
  kind: 'invalid_custom_contact_fields',
  label,
  reason,
  message,
  timestamp: new Date(),
});

/**
 * Checks the custom contact fields a business saves in booking setup and
 * returns them cleaned up: labels and options trimmed, options dropped from
 * every type but select.
 *
 * Answers are stored by label, so labels must be unique (ignoring case).
 */
export function validateCustomContactFields(
  fields: CustomContactField[],
): Result<CustomContactField[], InvalidCustomContactFieldsError> {
  const labels = new Set<string>();
  const cleaned: CustomContactField[] = [];

  for (const field of fields) {
    const label = field.label.trim();
    if (label.length === 0)
      return err(invalidField(label, 'empty_label', 'Every custom field needs a label'));

    const key = label.toLowerCase();
    if (labels.has(key))
      return err(
        invalidField(label, 'duplicate_label', `More than one custom field is called "${label}"`),
      );
    labels.add(key);

    if (!isFieldType(field.type))
      return err(
        invalidField(label, 'unknown_type', `Custom field "${label}" has an unknown type`),
      );

    if (field.type !== 'select') {
      cleaned.push({ label, enabled: field.enabled, required: field.required, type: field.type });
      continue;
    }

    const options = (field.options ?? []).map((option) => option.trim());
    if (options.length === 0)
      return err(
        invalidField(label, 'missing_options', `Custom field "${label}" needs at least one option`),
      );
    if (options.some((option) => option.length === 0))
      return err(
        invalidField(label, 'empty_option', `Custom field "${label}" has an empty option`),
      );
    if (new Set(options.map((option) => option.toLowerCase())).size !== options.length)
      return err(
        invalidField(
          label,
          'duplicate_option',
          `Custom field "${label}" has the same option twice`,
        ),
      );

    cleaned.push({
      label,
      enabled: field.enabled,
      required: field.required,
      type: 'select',
      options,
    });
  }

  return ok(cleaned);
}

export interface ContactFieldValues {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
}

const STANDARD_CONTACT_CHECKS: ReadonlyArray<{
  key: RequiredContactFieldKey;
  setting: keyof Omit<BookingContactFields, 'customFields'>;
  label: string;
}> = [
  { key: 'firstName', setting: 'name', label: 'First name' },
  { key: 'lastName', setting: 'name', label: 'Last name' },
  { key: 'email', setting: 'email', label: 'Email' },
  { key: 'phone', setting: 'phone', label: 'Phone' },
  { key: 'address', setting: 'address', label: 'Address' },
];

/**
 * Checks that every standard contact field switched on and marked required by
 * the business's booking setup has a non-empty value.
 */
export function validateRequiredContactFields(
  fields: BookingContactFields,
  contact: ContactFieldValues,
): Result<void, MissingRequiredContactFieldError> {
  for (const check of STANDARD_CONTACT_CHECKS) {
    const config = fields[check.setting];
    if (!config.enabled || !config.required) continue;

    const raw = contact[check.key];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return err<MissingRequiredContactFieldError>({
        kind: 'missing_required_contact_field',
        field: check.key,
        message: `${check.label} is required`,
        timestamp: new Date(),
      });
    }
  }

  return ok(undefined);
}

const invalidAnswer = (
  label: string,
  reason: InvalidCustomFieldAnswerError['reason'],
  message: string,
): InvalidCustomFieldAnswerError => ({
  kind: 'invalid_custom_field_answer',
  label,
  reason,
  message,
  timestamp: new Date(),
});

/**
 * Checks a customer's answers to the business's enabled custom fields and
 * returns the answers to save on the booking, in the order the form shows the
 * fields. Each answer keeps a copy of its field's label and type.
 *
 * - Text input and text area: required means not empty. Empty answers are left out.
 * - Select: the answer must be one of the options. Required means one is chosen.
 * - Checkbox and switch: stored as `"true"` or `"false"`, and a missing answer is
 *   `"false"`. Required means it must be checked.
 *
 * Answers for fields that don't exist or are switched off are dropped.
 */
export function resolveCustomFieldAnswers(
  fields: CustomContactField[],
  answers: Record<string, unknown> | null | undefined,
): Result<CustomFieldAnswer[], InvalidCustomFieldAnswerError> {
  const resolved: CustomFieldAnswer[] = [];

  for (const field of fields) {
    if (!field.enabled) continue;
    const { label } = field;
    const raw = answers && Object.hasOwn(answers, label) ? answers[label] : undefined;

    if (isToggle(field.type)) {
      let checked: boolean;
      if (
        raw === undefined ||
        raw === null ||
        raw === '' ||
        raw === false ||
        raw === CUSTOM_FIELD_UNCHECKED
      )
        checked = false;
      else if (raw === true || raw === CUSTOM_FIELD_CHECKED) checked = true;
      else
        return err(
          invalidAnswer(label, 'invalid_value', `"${label}" must be checked or unchecked`),
        );

      if (field.required && !checked)
        return err(invalidAnswer(label, 'required', `"${label}" must be checked`));
      resolved.push({
        label,
        type: field.type,
        value: checked ? CUSTOM_FIELD_CHECKED : CUSTOM_FIELD_UNCHECKED,
      });
      continue;
    }

    if (raw !== undefined && raw !== null && typeof raw !== 'string')
      return err(invalidAnswer(label, 'invalid_value', `"${label}" must be text`));
    const value = (raw ?? '').trim();

    if (value.length === 0) {
      if (field.required) return err(invalidAnswer(label, 'required', `"${label}" is required`));
      continue;
    }

    if (field.type === 'select' && !(field.options ?? []).includes(value))
      return err(invalidAnswer(label, 'not_an_option', `"${label}" must be one of its options`));

    resolved.push({ label, type: field.type, value });
  }

  return ok(resolved);
}
