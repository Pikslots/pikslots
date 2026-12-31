import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/**
 * A moment in UTC, e.g. "2026-06-16T09:00:00.000Z". A time with an offset
 * ("+05:00") or none at all is refused, and so is a date that doesn't exist.
 */
export const PikSlotsUtcDateTimeValidation = () =>
  applyDecorators(
    IsISO8601(
      { strict: true },
      { message: '$property must be a valid ISO 8601 date and time' },
    ),
    Matches(/T\d{2}:\d{2}.*Z$/, {
      message:
        '$property must be a UTC time ending in "Z" (e.g. "2026-06-16T09:00:00.000Z")',
    }),
  );

/** A calendar day as YYYY-MM-DD. A day that doesn't exist, like 2026-02-30, is refused. */
export const PikSlotsDateValidation = () =>
  applyDecorators(
    Matches(/^\d{4}-\d{2}-\d{2}$/, {
      message: '$property must be in YYYY-MM-DD format',
    }),
    IsISO8601(
      { strict: true },
      { message: '$property must be a real calendar date' },
    ),
  );
