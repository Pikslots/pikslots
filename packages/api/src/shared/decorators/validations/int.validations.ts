import { applyDecorators } from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';

export const MAX_INT_COLUMN = 2_147_483_647; // the largest value a Postgres `integer` column holds

/** Whole number from `min` up to what an `integer` column holds. */
export const PikSlotsIntValidation = (min: number) =>
  applyDecorators(IsInt(), Min(min), Max(MAX_INT_COLUMN));
