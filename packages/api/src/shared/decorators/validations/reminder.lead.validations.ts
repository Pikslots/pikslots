import {
  Validate,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import {
  MAX_REMINDER_LEAD_MINUTES,
  MIN_REMINDER_LEAD_MINUTES,
  isValidReminderLead,
} from '@pikslots/domain';
import type { TimeUnit } from '@pikslots/domain';

@ValidatorConstraint({ name: 'reminderLead' })
class ReminderLeadConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const { unit } = args.object as { unit?: TimeUnit };
    if (typeof value !== 'number' || !unit) return false;
    return isValidReminderLead({ unit, value }); // an unknown unit is refused here too; its own check reports it
  }

  defaultMessage(): string {
    return `a reminder must be set between ${MIN_REMINDER_LEAD_MINUTES} minutes and ${MAX_REMINDER_LEAD_MINUTES / 1440} days before the booking`;
  }
}

/**
 * How long before a booking its reminder goes out: a whole number that, with
 * the `unit` next to it, is between 5 minutes and 30 days.
 */
export const PikSlotsReminderLeadValidation = () =>
  Validate(ReminderLeadConstraint);
