import type { BookingTeamEvent } from '@pikslots/domain';
import { formatIsoInTimezone } from '@pikslots/datetime';
import type { BookingTeamNotificationSnapshot } from '../../../shared/queue/jobs';

export interface BookingTeamNotificationContent {
  title: string;
  message: string;
  body: string[];
}

export interface BuildBookingTeamNotificationInput {
  event: BookingTeamEvent;
  booking: BookingTeamNotificationSnapshot;
  previous?: BookingTeamNotificationSnapshot;
  recipientUserId: string | null; // null for CC recipients (not a team member)
  customerName: string;
  teamMemberName: string;
  timeZone: string;
}

export function formatTeamDate(
  booking: BookingTeamNotificationSnapshot,
  timeZone: string,
): string {
  return formatIsoInTimezone(booking.bookingStartTime, timeZone, 'yyyy-MM-dd');
}

export function formatTimeRange(
  booking: BookingTeamNotificationSnapshot,
  timeZone: string,
): string {
  const start = formatIsoInTimezone(
    booking.bookingStartTime,
    timeZone,
    'h:mm a',
  );
  const end = formatIsoInTimezone(booking.bookingEndTime, timeZone, 'h:mm a');
  return `${formatTeamDate(booking, timeZone)}, ${start} – ${end}`;
}

export function isRescheduled(
  booking: BookingTeamNotificationSnapshot,
  previous: BookingTeamNotificationSnapshot | undefined,
): boolean {
  return (
    !!previous &&
    (previous.bookingStartTime !== booking.bookingStartTime ||
      previous.bookingEndTime !== booking.bookingEndTime)
  );
}

/** Builds the title/message for one recipient — reassignments read differently
 * for the team member who lost the booking vs. the one who gained it. */
export function buildBookingTeamNotificationContent(
  input: BuildBookingTeamNotificationInput,
): BookingTeamNotificationContent {
  const { event, booking, previous, recipientUserId, customerName, timeZone } =
    input;
  const service = booking.serviceTitle;
  const when = formatTimeRange(booking, timeZone);
  const isAssignee =
    recipientUserId !== null && recipientUserId === booking.userId;

  if (event === 'booking_created') {
    return {
      title: 'New booking',
      message: isAssignee
        ? `${customerName} booked ${service} with you for ${when}.`
        : `${customerName} booked ${service} with ${input.teamMemberName} for ${when}.`,
      body: [`Booking ${booking.bookingId} has been created.`],
    };
  }

  if (event === 'booking_cancelled') {
    return {
      title: 'Booking cancelled',
      message: `${customerName}'s ${service} booking for ${when} was cancelled.`,
      body: [`Booking ${booking.bookingId} has been cancelled.`],
    };
  }

  const reassigned = !!previous && previous.userId !== booking.userId;

  if (reassigned && recipientUserId !== null) {
    if (recipientUserId === previous.userId) {
      return {
        title: 'Booking reassigned',
        message: `${customerName}'s ${service} booking for ${when} was reassigned to ${input.teamMemberName}.`,
        body: [`Booking ${booking.bookingId} is no longer assigned to you.`],
      };
    }
    if (isAssignee) {
      return {
        title: 'Booking assigned to you',
        message: `${customerName}'s ${service} booking for ${when} is now assigned to you.`,
        body: [`Booking ${booking.bookingId} has been assigned to you.`],
      };
    }
  }

  if (isRescheduled(booking, previous)) {
    return {
      title: 'Booking rescheduled',
      message: `${customerName}'s ${service} booking was moved to ${when}.`,
      body: [
        `Booking ${booking.bookingId} was rescheduled.`,
        `Previously: ${formatTimeRange(previous!, timeZone)}`,
        `Now: ${when}`,
      ],
    };
  }

  return {
    title: 'Booking updated',
    message: `${customerName}'s ${service} booking for ${when} was updated.`,
    body: [`Booking ${booking.bookingId} has been updated.`],
  };
}
