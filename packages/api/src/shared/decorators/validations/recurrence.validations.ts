import { applyDecorators } from '@nestjs/common';
import { IsOptional, MaxLength, ValidateBy } from 'class-validator';
import { isSupportedRecurrence } from 'src/shared/timeoff/recurrence';

/** Optional repeat rule, e.g. "FREQ=WEEKLY;BYDAY=FR". */
export const PikSlotsOptionalRecurrenceValidation = () =>
  applyDecorators(
    IsOptional(),
    MaxLength(255),
    ValidateBy({
      name: 'isSupportedRecurrence',
      validator: {
        validate: isSupportedRecurrence,
        defaultMessage: () =>
          'recurrence must be a daily, weekly, monthly or yearly rule using only FREQ, INTERVAL, BYDAY, COUNT and UNTIL',
      },
    }),
  );
