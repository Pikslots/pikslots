import type { Booking, BookingTeamEvent } from '@pikslots/domain';
import { Job } from 'bullmq';

// ── Job payload ───────────────────────────────────────────────────────────────
// The booking is snapshotted into the job (instead of re-read by id) because a
// cancelled booking is soft-deleted, and an update needs the previous state to
// describe what changed.

export interface BookingTeamNotificationSnapshot {
  id: string; // the booking's database id, or the class session's for a class booking
  isClass?: boolean; // a seat in a class session rather than a service appointment
  isDeleted?: boolean; // deleted, so there is nothing left to open in the app
  bookingId: string;
  bookingStartTime: string; // ISO 8601 UTC
  bookingEndTime: string; // ISO 8601 UTC
  serviceTitle: string;
  userId: string | null; // assigned team member
  customerId: string;
}

export interface BookingTeamNotificationJobData {
  event: BookingTeamEvent;
  businessId: string;
  actorUserId: string | null; // null when the booking came from the public booking page
  booking: BookingTeamNotificationSnapshot;
  previous?: BookingTeamNotificationSnapshot; // only for booking_updated
}

export type BookingTeamNotificationJob = Job<
  BookingTeamNotificationJobData,
  void,
  BookingTeamEvent
>;

export function toBookingTeamNotificationSnapshot(
  booking: Booking,
): BookingTeamNotificationSnapshot {
  return {
    id: booking.id,
    ...(booking.isDeleted ? { isDeleted: true } : {}),
    bookingId: booking.bookingId,
    bookingStartTime: booking.bookingStartTime,
    bookingEndTime: booking.bookingEndTime,
    serviceTitle: booking.serviceSnapshot.title,
    userId: booking.userId,
    customerId: booking.customerId,
  };
}
