import { lastChangeTime } from '@pikslots/domain';
import type {
  BookingCustomerEvent,
  BookingPolicies,
  BookingSetup,
} from '@pikslots/domain';
import {
  formatEmailDateTime,
  formatEmailDateTimeRange,
} from '../../../shared/email/email.format';
import type { EmailFormat } from '../../../shared/email/email.format';
import type {
  BookingCustomerNotificationActor,
  BookingCustomerNotificationSnapshot,
} from '../../../shared/queue/jobs';

export interface BookingCustomerUpdateContent {
  subject: string;
  intro: string;
  previousServiceName: string;
  timeRange: string;
  previousTimeRange: string;
  previousTeamMemberName: string;
}

export interface BuildBookingCustomerUpdateInput {
  event: Exclude<BookingCustomerEvent, 'booking_created'>;
  booking: BookingCustomerNotificationSnapshot;
  previous?: BookingCustomerNotificationSnapshot;
  actor: BookingCustomerNotificationActor; // who changed or cancelled it
  businessName: string;
  teamMemberName: string;
  previousTeamMemberName: string;
  format: EmailFormat;
}

export interface BuildCustomerManageBookingNoteInput {
  bookingStartTime: string;
  setup: Pick<BookingSetup, 'allowRescheduling' | 'allowCancellations'>;
  cancellationPolicy: BookingPolicies['cancellationPolicy'];
  businessName: string;
  format: EmailFormat;
  now?: Date;
}

/**
 * Tells the customer how late they can still change the booking online. The
 * cutoff is the same one the API enforces, shown where the business is.
 * Names only the actions the business offers; empty when it offers neither.
 */
export function buildCustomerManageBookingNote(
  input: BuildCustomerManageBookingNoteInput,
): string {
  const { bookingStartTime, setup, cancellationPolicy } = input;
  const actions = [
    setup.allowRescheduling ? 'reschedule' : '',
    setup.allowCancellations ? 'cancel' : '',
  ]
    .filter(Boolean)
    .join(' or ');
  if (!actions) return '';

  const now = input.now ?? new Date();
  const cutoff = lastChangeTime(bookingStartTime, cancellationPolicy);
  if (cutoff.getTime() <= now.getTime())
    return `It's too late to ${actions} this booking online. To make a change, contact ${input.businessName} directly.`;

  if (cutoff.getTime() === Date.parse(bookingStartTime))
    return `You can ${actions} online any time before it starts, using the button above.`;

  const until = formatEmailDateTime(cutoff.toISOString(), input.format);
  return `You can ${actions} online until ${until}, using the button above.`;
}

/**
 * Subject, intro and the "was" values for a change or cancellation email. The
 * intro says who did it: the customer, from their "Manage booking" link, or
 * the business.
 */
export function buildBookingCustomerUpdateContent(
  input: BuildBookingCustomerUpdateInput,
): BookingCustomerUpdateContent {
  const { event, booking, previous, businessName, format } = input;
  const byCustomer = input.actor === 'customer';
  const kind = booking.isClass ? 'class booking' : 'booking';
  const timeRange = formatEmailDateTimeRange(booking, format);

  if (event === 'booking_cancelled') {
    return {
      subject: byCustomer
        ? `You cancelled your ${kind} — ${booking.bookingRef}`
        : `Your ${kind} has been cancelled — ${booking.bookingRef}`,
      intro: byCustomer
        ? `You cancelled your ${kind} for ${booking.serviceTitle} at ${businessName} on ${timeRange}.`
        : `${businessName} has cancelled your ${kind} for ${booking.serviceTitle} on ${timeRange}.`,
      previousServiceName: '',
      timeRange,
      previousTimeRange: '',
      previousTeamMemberName: '',
    };
  }

  const previousTimeRange = previous
    ? formatEmailDateTimeRange(previous, format)
    : '';
  const rescheduled = !!previousTimeRange && previousTimeRange !== timeRange;
  const teamMemberChanged =
    !!previous &&
    previous.userId !== booking.userId &&
    input.previousTeamMemberName !== input.teamMemberName;

  return {
    subject: byCustomer
      ? `You ${rescheduled ? 'rescheduled' : 'changed'} your ${kind} — ${booking.bookingRef}`
      : `Your ${kind} has changed — ${booking.bookingRef}`,
    intro: byCustomer
      ? `You ${rescheduled ? 'rescheduled' : 'made changes to'} your ${kind} at ${businessName}. The new details are below.`
      : `${businessName} has made changes to your ${kind}. The new details are below.`,
    previousServiceName:
      previous && previous.serviceTitle !== booking.serviceTitle
        ? previous.serviceTitle
        : '',
    timeRange,
    previousTimeRange: rescheduled ? previousTimeRange : '',
    previousTeamMemberName: teamMemberChanged
      ? input.previousTeamMemberName
      : '',
  };
}
