import type { Booking, BookingCustomerEvent } from '@pikslots/domain';
import { Job } from 'bullmq';

// ── Job payload ───────────────────────────────────────────────────────────────
// Snapshotted for the same reasons as the team notification: a cancelled
// booking is soft-deleted, and a change email shows the previous time.

export interface BookingCustomerNotificationSnapshot {
  /**
   * The booking's database id, for the "Manage booking" link. Left out for
   * class bookings and for jobs queued before the link existed.
   */
  bookingId?: string;
  bookingRef: string; // what the customer sees, e.g. BK3KX9M2P
  bookingStartTime: string; // ISO 8601 UTC
  bookingEndTime: string; // ISO 8601 UTC
  serviceTitle: string; // service or class title
  price: number; // minor units (cents)
  userId: string | null; // assigned team member or class provider
  customerId: string;
  isClass: boolean; // a seat in a class session rather than a service appointment
}

/** Who to write to instead of the customer's saved details. Public bookings pass what the guest typed. */
export interface BookingCustomerNotificationRecipient {
  email: string;
  firstName: string;
  lastName: string;
}

/** Who made the change: the customer, from their "Manage booking" link, or the business's team. */
export type BookingCustomerNotificationActor = 'customer' | 'team';

export interface BookingCustomerNotificationJobData {
  event: BookingCustomerEvent;
  businessId: string;
  actor?: BookingCustomerNotificationActor; // left out by jobs queued before it existed, which reads as the team
  booking: BookingCustomerNotificationSnapshot;
  previous?: BookingCustomerNotificationSnapshot; // only for booking_updated
  recipient?: BookingCustomerNotificationRecipient;
  /** Set when the booking was paid online: the confirmation gains a "Paid" line. */
  payment?: BookingCustomerNotificationPayment;
}

export interface BookingCustomerNotificationPayment {
  amount: string; // decimal string, e.g. "1500.00"
  currency: string;
  kind: 'full' | 'deposit';
  /** `authorized`: held, taken later by the business (two-step). */
  status: 'paid' | 'authorized';
}

/**
 * The "Paid" line of a confirmation email, e.g. "Deposit paid: $450.00".
 * `amount` is the payment's amount, already written as money.
 */
export function paidLine(
  payment: BookingCustomerNotificationPayment,
  amount: string,
): string {
  const what = payment.kind === 'deposit' ? 'Deposit' : 'Payment';
  return payment.status === 'authorized'
    ? `${what} of ${amount} authorized, taken by the business later`
    : `${what} paid: ${amount}`;
}

export type BookingCustomerNotificationJob = Job<
  BookingCustomerNotificationJobData,
  void,
  BookingCustomerEvent
>;

export function toBookingCustomerNotificationSnapshot(
  booking: Booking,
): BookingCustomerNotificationSnapshot {
  return {
    bookingId: booking.id,
    bookingRef: booking.bookingId,
    bookingStartTime: booking.bookingStartTime,
    bookingEndTime: booking.bookingEndTime,
    serviceTitle: booking.serviceSnapshot.title,
    price: booking.serviceSnapshot.cost,
    userId: booking.userId,
    customerId: booking.customerId,
    isClass: false,
  };
}
