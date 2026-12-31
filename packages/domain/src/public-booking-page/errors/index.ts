import type { ErrorShape, InfrastructureError } from '../../shared';
import type { BookingConflictError } from '../../booking/errors';
import type { CustomerManageBookingBlockedReason } from '../customer.manage.booking.policy';

export type PublicBookingPageDetailsNotFound = ErrorShape & {
  kind: 'booking_page_not_found';
  by: 'businessSlug';
  value: string;
};

/** The business has switched off online booking, so its public page takes no bookings. */
export type OnlineBookingDisabledError = ErrorShape & {
  kind: 'online_booking_disabled';
  businessId: string;
};

/**
 * The booking starts sooner than the business's lead time allows, or after
 * its scheduling window ends, so the public page would not have offered it.
 */
export type OutsideBookingWindowError = ErrorShape & {
  kind: 'outside_booking_window';
};

/** The business requires accepting its terms and conditions before booking. */
export type TermsNotAcceptedError = ErrorShape & {
  kind: 'terms_not_accepted';
};
/** The "Manage booking" link can't be used: it was tampered with, or a newer
 * email replaced it (the booking was moved, or cancelled).
 */
export type CustomerManageBookingLinkInvalidError = ErrorShape & {
  kind: 'customer_manage_booking_link_invalid';
  reason: 'expired' | 'invalid';
};

/** The customer asked to reschedule or cancel when that isn't offered for this booking. */
export type CustomerManageBookingNotAllowedError = ErrorShape & {
  kind: 'customer_manage_booking_not_allowed';
  action: 'reschedule' | 'cancel';
  /** `no_email`: there is no address on file to send the verification code to. */
  reason: CustomerManageBookingBlockedReason;
};

/** The emailed verification code is wrong, expired or already used. */
export type CustomerManageBookingCodeInvalidError = ErrorShape & {
  kind: 'customer_manage_booking_code_invalid';
};

/** A code was sent moments ago; the customer has to wait before asking again. */
export type CustomerManageBookingCodeTooSoonError = ErrorShape & {
  kind: 'customer_manage_booking_code_too_soon';
};

/** The new time is outside the times the business takes online bookings for. */
export type CustomerManageBookingTimeUnavailableError = ErrorShape & {
  kind: 'customer_manage_booking_time_unavailable';
  bookingStartTime: string;
};

/** Everything that can stop a customer acting on their "Manage booking" link. */
export type CustomerManageBookingError =
  | CustomerManageBookingLinkInvalidError
  | CustomerManageBookingNotAllowedError
  | CustomerManageBookingCodeInvalidError
  | CustomerManageBookingCodeTooSoonError
  | CustomerManageBookingTimeUnavailableError
  | BookingConflictError
  | InfrastructureError;
