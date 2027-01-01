import { applyDecorators } from '@nestjs/common';
import { IsOptional, ValidateBy } from 'class-validator';
import { isTimeOfDay } from '@pikslots/domain';

const HH_MM_MESSAGE =
  'Time must be between 00:00 and 23:59 in HH:mm format (e.g. 09:30)';

const IsTimeOfDay = () =>
  ValidateBy({
    name: 'timeOfDay',
    validator: {
      validate: (value: unknown) => isTimeOfDay(value),
      defaultMessage: () => HH_MM_MESSAGE,
    },
  });

/** Required 24-hour time string in HH:mm format, from 00:00 to 23:59. */
export const PikSlotsTimeValidation = () => applyDecorators(IsTimeOfDay());

/** Optional 24-hour time string in HH:mm format, from 00:00 to 23:59. */
export const PikSlotsOptionalTimeValidation = () =>
  applyDecorators(IsOptional(), IsTimeOfDay());
