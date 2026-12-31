import { lastChangeTime } from '@pikslots/domain';
import type {
  BookingCustomerEvent,
  BookingPolicies,
  BookingSetup,
} from '@pikslots/domain';
import { formatIsoInTimezone } from '@pikslots/datetime';
import type { BookingCustomerNotificationSnapshot } from '../../../shared/queue/jobs';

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
  businessName: string;
  teamMemberName: string;
  previousTeamMemberName: string;
  timeZone: string;
}

export function formatCustomerTimeRange(
  booking: BookingCustomerNotificationSnapshot,
  timeZone: string,
): string {
  const date = formatCustomerDate(booking, timeZone);
  const start = formatIsoInTimezone(
    booking.bookingStartTime,
    timeZone,
    'h:mm a',
  );
  const end = formatIsoInTimezone(booking.bookingEndTime, timeZone, 'h:mm a');
  return `${date}, ${start} – ${end}`;
}

/** The booking's date where the business is, e.g. 2026-06-16. */
export function formatCustomerDate(
  booking: BookingCustomerNotificationSnapshot,
  timeZone: string,
): string {
  return formatIsoInTimezone(booking.bookingStartTime, timeZone, 'yyyy-MM-dd');
}

export interface BuildCustomerManageBookingNoteInput {
  bookingStartTime: string;
  setup: Pick<BookingSetup, 'allowRescheduling' | 'allowCancellations'>;
  cancellationPolicy: BookingPolicies['cancellationPolicy'];
  businessName: string;
  timeZone: string;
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
  const { bookingStartTime, setup, cancellationPolicy, timeZone } = input;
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

  const until = formatIsoInTimezone(
    cutoff.toISOString(),
    timeZone,
    'yyyy-MM-dd, h:mm a',
  );
  return `You can ${actions} online until ${until}, using the button above.`;
}

/** Subject, intro and the "was" values for a change or cancellation email. */
export function buildBookingCustomerUpdateContent(
  input: BuildBookingCustomerUpdateInput,
): BookingCustomerUpdateContent {
  const { event, booking, previous, businessName, timeZone } = input;
  const kind = booking.isClass ? 'class booking' : 'booking';
  const timeRange = formatCustomerTimeRange(booking, timeZone);

  if (event === 'booking_cancelled') {
    return {
      subject: `Your ${kind} has been cancelled — ${booking.bookingRef}`,
      intro: `Your ${kind} for ${booking.serviceTitle} at ${businessName} on ${timeRange} has been cancelled.`,
      previousServiceName: '',
      timeRange,
      previousTimeRange: '',
      previousTeamMemberName: '',
    };
  }

  const previousTimeRange = previous
    ? formatCustomerTimeRange(previous, timeZone)
    : '';
  const teamMemberChanged =
    !!previous &&
    previous.userId !== booking.userId &&
    input.previousTeamMemberName !== input.teamMemberName;

  return {
    subject: `Your ${kind} has changed — ${booking.bookingRef}`,
    intro: `${businessName} has made changes to your ${kind}. The new details are below.`,
    previousServiceName:
      previous && previous.serviceTitle !== booking.serviceTitle
        ? previous.serviceTitle
        : '',
    timeRange,
    previousTimeRange:
      previousTimeRange && previousTimeRange !== timeRange
        ? previousTimeRange
        : '',
    previousTeamMemberName: teamMemberChanged
      ? input.previousTeamMemberName
      : '',
  };
}
