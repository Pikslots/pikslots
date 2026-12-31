import type { SupportedSoundTypes } from '../types';

export interface AppointmentReminders {
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  reminderSoundType: SupportedSoundTypes;
}

export const APPOINTMENT_REMINDER_MINUTES_BEFORE = [5, 10, 15, 30, 60] as const; // the times a member can choose from

/** Whether a member can be reminded this many minutes before an appointment. */
export function isValidAppointmentReminderMinutes(minutes: number): boolean {
  return (APPOINTMENT_REMINDER_MINUTES_BEFORE as readonly number[]).includes(minutes);
}
