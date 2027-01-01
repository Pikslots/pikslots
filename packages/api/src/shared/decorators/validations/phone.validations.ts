import { applyDecorators } from '@nestjs/common';
import { IsOptional, Matches, MaxLength, ValidateBy } from 'class-validator';
import {
  PHONE_MAX_DIGITS,
  PHONE_MIN_DIGITS,
  isCallingCode,
  isEmptyOrPhoneNumber,
} from '@pikslots/shared';

/**
 * Optional E.164 phone number (e.g. "+12025551234").
 * When present, must start with "+" followed by 2–15 digits.
 */
export const PikSlotsPhoneValidation = () =>
  applyDecorators(
    IsOptional(),
    Matches(/^\+[1-9]\d{1,14}$/, {
      message: 'phone must be a valid E.164 number (e.g. "+12025551234")',
    }),
  );

/**
 * A phone as people type it: empty or null for no phone, or digits with an
 * optional leading "+" and spaces, brackets, dots or dashes, 6–15 digits in
 * all (e.g. "+1 (555) 123-4567"). `label` names the field in the message.
 */
export const PikSlotsOptionalPhoneNumberValidation = (label?: string) =>
  applyDecorators(
    IsOptional(),
    MaxLength(
      50,
      label ? { message: `${label} must be at most 50 characters` } : {},
    ),
    ValidateBy({
      name: 'phoneNumber',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isEmptyOrPhoneNumber(value),
        defaultMessage: (args) =>
          `${label ?? args?.property} must be a phone number of ${PHONE_MIN_DIGITS} to ${PHONE_MAX_DIGITS} digits`,
      },
    }),
  );

/** A calling code such as "+1" or "+971". */
export const PikSlotsCallingCodeValidation = () =>
  ValidateBy({
    name: 'callingCode',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' && isCallingCode(value),
      defaultMessage: (args) =>
        `${args?.property} must be a calling code such as +1`,
    },
  });
