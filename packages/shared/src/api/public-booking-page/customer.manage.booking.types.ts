import type { BookingStatus } from '../booking';
import type { TimeUnit } from '../business';

/** What a customer can do from the "Manage booking" link in their booking emails. */
export type CustomerManageBookingAction = 'reschedule' | 'cancel';

/**
 * Why an action is not offered: the booking is cancelled, the action is
 * switched off by the business, the booking has already started, it starts
 * sooner than the cancellation policy allows, or there is no email on file to
 * send the verification code to.
 */
export type CustomerManageBookingBlockedReason =
  | 'cancelled'
  | 'disabled'
  | 'started'
  | 'too_late'
  | 'no_email';

/** The API's message for a link replaced by a newer email, so the page can say so. */
export const CUSTOMER_MANAGE_BOOKING_LINK_EXPIRED_MESSAGE = 'This booking link has expired';

/** The API's message for a wrong or used-up verification code. */
export const CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE = 'The verification code is not valid';

/** How long a verification code works, and how soon another can be sent. */
export const CUSTOMER_MANAGE_BOOKING_CODE_LIMITS = {
  expiryInMins: 5,
  resendCooldownInSeconds: 60,
  length: 6,
} as const;

export interface CustomerManageBookingActionState {
  allowed: boolean;
  /** Null when `allowed`. */
  blockedReason: CustomerManageBookingBlockedReason | null;
}

export interface CustomerManageBookingResponse {
  businessSlug: string;
  businessName: string;
  bookingRef: string;
  serviceId: string;
  serviceTitle: string;
  durationInMins: number;
  /** The assigned team member; a reschedule keeps them. */
  userId: string | null;
  teamMemberName: string;
  bookingStartTime: string; // ISO 8601 UTC
  bookingEndTime: string; // ISO 8601 UTC
  status: BookingStatus; // 'cancelled' once the business or the customer called it off
  timeZone: string;
  customerName: string;
  /** Where the verification code goes, partly hidden, e.g. "ja***@example.com". */
  maskedEmail: string;
  reschedule: CustomerManageBookingActionState;
  cancel: CustomerManageBookingActionState;
  /**
   * The cancellation policy as the page states it, e.g. 1 hour before the
   * start; null when the customer can change the booking any time before it starts.
   */
  cancellationPolicy: { unit: TimeUnit; value: number } | null;
}

export interface CustomerRequestBookingCodeInput {
  action: CustomerManageBookingAction;
}

export interface CustomerRequestBookingCodeResponse {
  maskedEmail: string;
}

export interface CustomerCancelBookingInput {
  code: string;
}

export interface CustomerRescheduleBookingInput {
  code: string;
  bookingStartTime: string; // ISO 8601 UTC
}

export interface CustomerManageBookingChangedResponse {
  bookingRef: string;
  bookingStartTime: string; // ISO 8601 UTC
  bookingEndTime: string; // ISO 8601 UTC
  /** Set after a reschedule: the old link stops working, so the page moves to this one. */
  token: string | null;
}
