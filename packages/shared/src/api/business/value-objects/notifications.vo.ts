import type { NotificationType, TimeUnit } from '../types';

export interface TeamNotifications {
  notifyBookingConfirmation: boolean;
  notifyBookingChanges: boolean;
  notifyBookingCancellations: boolean;
  bookingRemindersTime: { active: boolean; type: NotificationType; unit: TimeUnit; value: number };
  extraCCEmails: string[];
}

export interface CustomerNotifications {
  notifyBookingConfirmation: boolean;
  notifyBookingChanges: boolean;
  notifyBookingCancellations: boolean;
  bookingRemindersTime: { active: boolean; type: NotificationType; unit: TimeUnit; value: number };
}

export interface NotificationCustomization {
  emailSenderName: string;
  emailSignature: string;
}

// --- Reminder time. Mirrors @pikslots/domain's notifications.vo ---

export const MIN_REMINDER_LEAD_MINUTES = 5;
export const MAX_REMINDER_LEAD_MINUTES = 30 * 24 * 60; // 30 days

const MINUTES_PER_TIME_UNIT: Record<TimeUnit, number> = {
  minutes: 1,
  hours: 60,
  days: 24 * 60,
  weeks: 7 * 24 * 60,
  months: 30 * 24 * 60, // a month counts as 30 days
};

/** How many minutes `value` `unit`s is, a month counting as 30 days. */
export function timeValueInMinutes(time: { unit: TimeUnit; value: number }): number {
  return time.value * MINUTES_PER_TIME_UNIT[time.unit];
}

/** Whether a reminder can be set this long before a booking: a whole number between 5 minutes and 30 days. */
export function isValidReminderLead(time: { unit: TimeUnit; value: number }): boolean {
  const minutes = timeValueInMinutes(time);
  return (
    Number.isInteger(time.value) &&
    minutes >= MIN_REMINDER_LEAD_MINUTES &&
    minutes <= MAX_REMINDER_LEAD_MINUTES
  );
}
