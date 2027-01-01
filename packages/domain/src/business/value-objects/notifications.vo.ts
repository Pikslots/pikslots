import type { NotificationType, TimeUnit } from '../types';

/** When a booking's reminder goes out, and how. Settings → Notifications → Reminders. */
export interface BookingRemindersTime {
  active: boolean;
  type: NotificationType; // only `email` sends anything; `sms` is saved but not sent yet
  unit: TimeUnit;
  value: number; // how many `unit`s before the booking starts
}

export const MIN_REMINDER_LEAD_MINUTES = 5;
export const MAX_REMINDER_LEAD_MINUTES = 30 * 24 * 60; // 30 days. The reminder task only looks this far ahead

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

/** How many minutes before a booking starts its reminder is due. */
export function reminderLeadMinutes(time: Pick<BookingRemindersTime, 'unit' | 'value'>): number {
  return timeValueInMinutes(time);
}

/** Whether a reminder can be set this long before a booking. */
export function isValidReminderLead(time: Pick<BookingRemindersTime, 'unit' | 'value'>): boolean {
  const minutes = reminderLeadMinutes(time);
  return (
    Number.isInteger(time.value) &&
    minutes >= MIN_REMINDER_LEAD_MINUTES &&
    minutes <= MAX_REMINDER_LEAD_MINUTES
  );
}

export interface BusinessTeamNotifications {
  notifyBookingConfirmation: boolean;
  notifyBookingChanges: boolean;
  notifyBookingCancellations: boolean;
  bookingRemindersTime: BookingRemindersTime;
  extraCCEmails: string[];
}

export interface BusinessCustomerNotifications {
  notifyBookingConfirmation: boolean;
  notifyBookingChanges: boolean;
  notifyBookingCancellations: boolean;
  bookingRemindersTime: BookingRemindersTime;
}

export interface BusinessNotificationCustomization {
  emailSenderName: string;
  emailSignature: string;
}
