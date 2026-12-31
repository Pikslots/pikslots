import type { Job } from 'bullmq';

export const BOOKING_REMINDER_JOBS = {
  CUSTOMER: 'booking.reminder.customer', // remind the booking's customer
  TEAM: 'booking.reminder.team', // remind the assigned team member
} as const;

export type BookingReminderJobName =
  (typeof BOOKING_REMINDER_JOBS)[keyof typeof BOOKING_REMINDER_JOBS];

/**
 * One reminder the reminder task claimed. The booking is read again when the
 * job runs, so a booking cancelled or moved in between gets no reminder for
 * the old time.
 */
export interface BookingReminderJobData {
  bookingId: string; // the booking's database id
  bookingStartTime: string; // ISO 8601 UTC. The start time the reminder was claimed for
}

export type BookingReminderJob = Job<
  BookingReminderJobData,
  void,
  BookingReminderJobName
>;
