import { applyDecorators } from '@nestjs/common';
import {
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateBy,
} from 'class-validator';
import { isEmptyOrExternalUrl } from '@pikslots/shared';

/** Required URL. */
export const PikSlotsUrlValidation = () => applyDecorators(IsUrl());

/** Optional URL. */
export const PikSlotsOptionalUrlValidation = () =>
  applyDecorators(IsOptional(), IsUrl());

/**
 * A link a business shows on its booking page (website, socials, terms,
 * redirect): empty for no link, or an http(s) link to a real host. Anything
 * else, `javascript:` included, is refused.
 */
export const PikSlotsExternalLinkValidation = (maxLength = 500) =>
  applyDecorators(
    IsString(),
    MaxLength(maxLength),
    ValidateBy({
      name: 'externalLink',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isEmptyOrExternalUrl(value),
        defaultMessage: (args) =>
          `${args?.property} must be an http or https link, such as https://example.com`,
      },
    }),
  );
