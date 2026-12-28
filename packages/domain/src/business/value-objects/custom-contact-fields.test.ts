import { describe, it, expect } from 'vitest';
import {
  normalizeContactFields,
  resolveCustomFieldAnswers,
  validateCustomContactFields,
  validateRequiredContactFields,
} from './custom-contact-fields';
import type { BookingContactFields, CustomContactField } from './booking.vo';

const field = (overrides: Partial<CustomContactField> = {}): CustomContactField => ({
  label: 'Notes',
  enabled: true,
  required: false,
  type: 'text',
  ...overrides,
});

const standard = { enabled: true, required: false };

describe('normalizeContactFields', () => {
  it('reads a custom field saved without a type as a text input', () => {
    const stored = {
      name: standard,
      email: standard,
      phone: standard,
      address: standard,
      customFields: [{ label: 'City', enabled: true, required: false }],
    } as unknown as BookingContactFields;

    expect(normalizeContactFields(stored).customFields).toEqual([
      { label: 'City', enabled: true, required: false, type: 'text' },
    ]);
  });

  it('keeps options only on a select', () => {
    const stored = {
      name: standard,
      email: standard,
      phone: standard,
      address: standard,
      customFields: [
        field({ type: 'select', label: 'Size', options: ['S', 'M'] }),
        field({ type: 'checkbox', label: 'Agree', options: ['x'] }),
        field({ type: 'select', label: 'Empty', options: undefined }),
      ],
    } as BookingContactFields;

    expect(normalizeContactFields(stored).customFields).toEqual([
      { label: 'Size', enabled: true, required: false, type: 'select', options: ['S', 'M'] },
      { label: 'Agree', enabled: true, required: false, type: 'checkbox' },
      { label: 'Empty', enabled: true, required: false, type: 'select', options: [] },
    ]);
  });
});

describe('validateCustomContactFields', () => {
  it('accepts every field type and trims labels and options', () => {
    const result = validateCustomContactFields([
      field({ label: ' Notes ', type: 'textarea' }),
      field({ label: 'Agree', type: 'checkbox', required: true }),
      field({ label: 'Newsletter', type: 'switch' }),
      field({ label: 'Size', type: 'select', options: [' S ', 'M'] }),
      field({ label: 'City' }),
    ]);

    expect(result).toEqual({
      ok: true,
      value: [
        { label: 'Notes', enabled: true, required: false, type: 'textarea' },
        { label: 'Agree', enabled: true, required: true, type: 'checkbox' },
        { label: 'Newsletter', enabled: true, required: false, type: 'switch' },
        { label: 'Size', enabled: true, required: false, type: 'select', options: ['S', 'M'] },
        { label: 'City', enabled: true, required: false, type: 'text' },
      ],
    });
  });

  it('drops options from fields that are not a select', () => {
    const result = validateCustomContactFields([field({ type: 'text', options: ['a'] })]);
    expect(result.ok && result.value[0]).toEqual({
      label: 'Notes',
      enabled: true,
      required: false,
      type: 'text',
    });
  });

  it.each([
    ['empty_label', [field({ label: '  ' })]],
    ['duplicate_label', [field({ label: 'City' }), field({ label: 'city ' })]],
    ['unknown_type', [field({ type: 'date' as CustomContactField['type'] })]],
    ['missing_options', [field({ type: 'select', options: [] })]],
    ['missing_options', [field({ type: 'select' })]],
    ['empty_option', [field({ type: 'select', options: ['S', ' '] })]],
    ['duplicate_option', [field({ type: 'select', options: ['S', 's'] })]],
  ])('rejects %s', (reason, fields) => {
    const result = validateCustomContactFields(fields);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('invalid_custom_contact_fields');
      expect(result.error.reason).toBe(reason);
    }
  });
});

describe('resolveCustomFieldAnswers', () => {
  const fields: CustomContactField[] = [
    field({ label: 'Notes', type: 'textarea' }),
    field({ label: 'Agree', type: 'checkbox', required: true }),
    field({ label: 'Newsletter', type: 'switch' }),
    field({ label: 'Size', type: 'select', options: ['S', 'M'] }),
    field({ label: 'Hidden', enabled: false, required: true }),
  ];

  it('stores toggles as "true"/"false" and leaves out empty text and selects', () => {
    const result = resolveCustomFieldAnswers(fields, { Notes: '  ', Agree: 'true' });
    expect(result).toEqual({
      ok: true,
      value: [
        { label: 'Agree', type: 'checkbox', value: 'true' },
        { label: 'Newsletter', type: 'switch', value: 'false' },
      ],
    });
  });

  it('accepts booleans for toggles and a configured option for a select', () => {
    const result = resolveCustomFieldAnswers(fields, {
      Notes: ' Window seat ',
      Agree: true,
      Newsletter: false,
      Size: 'M',
    });
    expect(result).toEqual({
      ok: true,
      value: [
        { label: 'Notes', type: 'textarea', value: 'Window seat' },
        { label: 'Agree', type: 'checkbox', value: 'true' },
        { label: 'Newsletter', type: 'switch', value: 'false' },
        { label: 'Size', type: 'select', value: 'M' },
      ],
    });
  });

  it('keeps the form order, not the order the answers were sent in', () => {
    const result = resolveCustomFieldAnswers(fields, { Size: 'S', Agree: 'true', Notes: 'hi' });
    expect(result.ok && result.value.map((a) => a.label)).toEqual([
      'Notes',
      'Agree',
      'Newsletter',
      'Size',
    ]);
  });

  it('drops answers for unknown and disabled fields', () => {
    const result = resolveCustomFieldAnswers(fields, { Agree: 'true', Hidden: 'x', Other: 'y' });
    expect(result.ok && result.value.map((a) => a.label)).toEqual(['Agree', 'Newsletter']);
  });

  it.each([
    ['an unchecked required checkbox', 'Agree', 'required', { Agree: 'false' }],
    ['a missing required checkbox', 'Agree', 'required', {}],
    [
      'a toggle that is not true or false',
      'Newsletter',
      'invalid_value',
      { Agree: 'true', Newsletter: 'yes' },
    ],
    [
      'a select value that is not an option',
      'Size',
      'not_an_option',
      { Agree: 'true', Size: 'XL' },
    ],
    ['text that is not a string', 'Notes', 'invalid_value', { Agree: 'true', Notes: 3 }],
  ])('rejects %s', (_name, label, reason, answers) => {
    const result = resolveCustomFieldAnswers(fields, answers);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('invalid_custom_field_answer');
      expect(result.error.label).toBe(label);
      expect(result.error.reason).toBe(reason);
    }
  });

  it('requires text and a choice when the field is required', () => {
    const required = [
      field({ label: 'Notes', required: true }),
      field({ label: 'Size', type: 'select', options: ['S'], required: true }),
    ];
    const noText = resolveCustomFieldAnswers(required, { Size: 'S' });
    expect(!noText.ok && noText.error.label).toBe('Notes');
    const noChoice = resolveCustomFieldAnswers(required, { Notes: 'hi' });
    expect(!noChoice.ok && noChoice.error.label).toBe('Size');
  });
});

describe('validateRequiredContactFields', () => {
  const baseFields: BookingContactFields = {
    name: { enabled: true, required: true },
    email: { enabled: true, required: true },
    phone: { enabled: true, required: true },
    address: { enabled: true, required: true },
    customFields: [],
  };

  const fullContact = {
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@example.com',
    phone: '+1 555 0100',
    address: '123 Main St',
  };

  it('passes when every enabled required contact field is present', () => {
    expect(validateRequiredContactFields(baseFields, fullContact)).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it('ignores fields that are optional or disabled even when marked required', () => {
    const fields: BookingContactFields = {
      name: { enabled: true, required: true },
      email: { enabled: true, required: false },
      phone: { enabled: false, required: true },
      address: { enabled: false, required: false },
      customFields: [],
    };
    expect(
      validateRequiredContactFields(fields, {
        firstName: 'Jane',
        lastName: 'Doe',
        email: '',
        phone: null,
      }),
    ).toEqual({ ok: true, value: undefined });
  });

  it.each([
    ['firstName', { ...fullContact, firstName: '   ' }],
    ['lastName', { ...fullContact, lastName: '' }],
    ['email', { ...fullContact, email: null }],
    ['phone', { ...fullContact, phone: undefined }],
    ['address', { ...fullContact, address: '  ' }],
  ] as const)('rejects missing or blank %s with a field error', (expectedField, contact) => {
    const result = validateRequiredContactFields(baseFields, contact);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('missing_required_contact_field');
      expect(result.error.field).toBe(expectedField);
    }
  });
});
