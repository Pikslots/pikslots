import { applyDecorators } from '@nestjs/common';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_DIFFERENT_CHARACTERS,
  PASSWORD_MIN_LENGTH,
  isTooSimplePassword,
} from '@pikslots/shared';
import { IsString, Length, MinLength, ValidateBy } from 'class-validator';

/** Password at login: string with a minimum of 8 characters. */
export const PikSlotsPasswordValidation = () =>
  applyDecorators(IsString(), MinLength(PASSWORD_MIN_LENGTH));

/**
 * A password being chosen: 8 to 100 characters, and not built from a handful
 * of repeated characters. Not for login, where older passwords must still work.
 */
export const PikSlotsNewPasswordValidation = () =>
  applyDecorators(
    IsString(),
    Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH),
    ValidateBy({
      name: 'isNotTooSimplePassword',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && !isTooSimplePassword(value),
        defaultMessage: () =>
          `Password is too simple. Use at least ${PASSWORD_MIN_DIFFERENT_CHARACTERS} different characters.`,
      },
    }),
  );
