import type { BookingTeamEvent } from '@pikslots/domain';
import { formatEmailDateTimeRange } from '../../../shared/email/email.format';
import type { EmailFormat } from '../../../shared/email/email.format';
import type { BookingTeamNotificationSnapshot } from '../../../shared/queue/jobs';

export interface BookingTeamNotificationContent {
  title: string;
  message: string;
  body: string[];
}

/**
 * Who made the change. A change made from the customer's "Manage booking" link
 * has no team member behind it. `name` is empty when the team member can't be
 * found, and the message then doesn't say who it was.
 */
export type BookingTeamNotificationActor =
  | { kind: 'customer' }
  | { kind: 'team'; name: string };

export interface BuildBookingTeamNotificationInput {
  event: BookingTeamEvent;
  booking: BookingTeamNotificationSnapshot;
  previous?: BookingTeamNotificationSnapshot;
  recipientUserId: string | null; // null for CC recipients (not a team member)
  actor: BookingTeamNotificationActor;
  customerName: string;
  teamMemberName: string;
  format: EmailFormat;
}

/** The booking's date and time where the business is, e.g. "June 16, 2026, 3:00 PM – 3:30 PM (EST)". */
export function formatTimeRange(
  booking: BookingTeamNotificationSnapshot,
  format: EmailFormat,
): string {
  return formatEmailDateTimeRange(booking, format);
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
  const {
    event,
    booking,
    previous,
    recipientUserId,
    actor,
    customerName,
    format,
  } = input;
  const service = booking.serviceTitle;
  const when = formatTimeRange(booking, format);
  const isAssignee =
    recipientUserId !== null && recipientUserId === booking.userId;

  if (event === 'booking_created') {
    const withWhom = isAssignee ? 'you' : input.teamMemberName;
    return {
      title: 'New booking',
      message: describeChange(actor, customerName, {
        byCustomer: `booked ${service} with ${withWhom} for ${when}`,
        byTeamMember: `booked ${customerName} in for ${service} with ${withWhom} for ${when}`,
        unnamed: `${customerName} was booked in for ${service} with ${withWhom} for ${when}`,
      }),
      body: [`Booking ${booking.bookingId} has been created.`],
    };
  }

  if (event === 'booking_cancelled') {
    return {
      title: 'Booking cancelled',
      message: describeChange(actor, customerName, {
        byCustomer: `cancelled their ${service} booking for ${when}`,
        byTeamMember: `cancelled ${customerName}'s ${service} booking for ${when}`,
        unnamed: `${customerName}'s ${service} booking for ${when} was cancelled`,
      }),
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
      message: describeChange(actor, customerName, {
        byCustomer: `moved their ${service} booking to ${when}`,
        byTeamMember: `moved ${customerName}'s ${service} booking to ${when}`,
        unnamed: `${customerName}'s ${service} booking was moved to ${when}`,
      }),
      body: [
        `Booking ${booking.bookingId} was rescheduled.`,
        `Previously: ${formatTimeRange(previous!, format)}`,
        `Now: ${when}`,
      ],
    };
  }

  return {
    title: 'Booking updated',
    message: describeChange(actor, customerName, {
      byCustomer: `updated their ${service} booking for ${when}`,
      byTeamMember: `updated ${customerName}'s ${service} booking for ${when}`,
      unnamed: `${customerName}'s ${service} booking for ${when} was updated`,
    }),
    body: [`Booking ${booking.bookingId} has been updated.`],
  };
}

/** One sentence that starts with whoever made the change, when that is known. */
function describeChange(
  actor: BookingTeamNotificationActor,
  customerName: string,
  wording: { byCustomer: string; byTeamMember: string; unnamed: string },
): string {
  if (actor.kind === 'customer')
    return `${customerName} ${wording.byCustomer}.`;
  if (actor.name) return `${actor.name} ${wording.byTeamMember}.`;
  return `${wording.unnamed}.`;
}
