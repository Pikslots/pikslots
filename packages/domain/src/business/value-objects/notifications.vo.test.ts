import { describe, it, expect } from 'vitest';
import { isValidReminderLead, reminderLeadMinutes } from './notifications.vo';

describe('reminderLeadMinutes', () => {
  it('turns each unit into minutes, counting a month as 30 days', () => {
    expect(reminderLeadMinutes({ unit: 'minutes', value: 45 })).toBe(45);
    expect(reminderLeadMinutes({ unit: 'hours', value: 24 })).toBe(1440);
    expect(reminderLeadMinutes({ unit: 'days', value: 2 })).toBe(2880);
    expect(reminderLeadMinutes({ unit: 'weeks', value: 1 })).toBe(10080);
    expect(reminderLeadMinutes({ unit: 'months', value: 1 })).toBe(43200);
  });
});

describe('isValidReminderLead', () => {
  it('accepts 5 minutes to 30 days', () => {
    expect(isValidReminderLead({ unit: 'minutes', value: 5 })).toBe(true);
    expect(isValidReminderLead({ unit: 'hours', value: 24 })).toBe(true);
    expect(isValidReminderLead({ unit: 'days', value: 30 })).toBe(true);
    expect(isValidReminderLead({ unit: 'months', value: 1 })).toBe(true);
  });

  it('refuses a time too close to the booking, too far from it, or not whole', () => {
    expect(isValidReminderLead({ unit: 'minutes', value: 0 })).toBe(false);
    expect(isValidReminderLead({ unit: 'minutes', value: 4 })).toBe(false);
    expect(isValidReminderLead({ unit: 'days', value: 31 })).toBe(false);
    expect(isValidReminderLead({ unit: 'weeks', value: 5 })).toBe(false);
    expect(isValidReminderLead({ unit: 'hours', value: 1.5 })).toBe(false);
  });
});
