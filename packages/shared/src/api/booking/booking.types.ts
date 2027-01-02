import type { BaseErrorResponse } from '../base.types';
import type { BookingPaymentStatus } from '../payment-transactions';
import type { CustomFieldAnswer } from '../business/value-objects';

// --- Shared value types ---

/**
 * Where a booking stands. Mirrors @pikslots/domain's BookingStatus.
 * A cancelled or no-show booking no longer holds its time.
 */
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
];

/** Statuses that can only be set once the booking has started. */
export const AFTER_START_BOOKING_STATUSES: readonly BookingStatus[] = ['completed', 'no_show'];

export interface ServiceSnapshotResponse {
  title: string;
  durationInMins: number;
  cost: number;
  colorCode: string;
}

// --- Request types ---

export interface RegisterBookingRequest {
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceId: string;
  userId: string;
  customerId: string;
  cost?: number; // price for this booking in minor units (cents); left out, the service's price. Title, color and duration come from the service and the booking's times
  status?: BookingStatus; // defaults to 'confirmed', which is confirmed to the customer
  notes?: string;
  ignoreAvailability?: boolean; // true books the time even outside the team member's working hours, or during their break or time off
}

/** Why a team member can't take a booking at a time, apart from other bookings. */
export type TeamMemberUnavailableReason = 'outside_working_hours' | 'break' | 'time_off';

/** The 409 a booking gets when the team member is off at its time and `ignoreAvailability` wasn't sent. */
export interface TeamMemberUnavailableErrorResponse extends BaseErrorResponse {
  kind: 'team_member_unavailable';
  reasons: TeamMemberUnavailableReason[];
}

/**
 * The 409 a delete gets while the service, customer or team member still has
 * bookings that haven't ended (cancelled and no-show ones aside), or the class
 * still has sessions with guests that haven't ended.
 */
export interface HasUpcomingBookingsErrorResponse extends BaseErrorResponse {
  kind: 'has_upcoming_bookings';
  upcomingBookings: number;
  upcomingClassSessions: number; // sessions the team member runs, the customer has a seat on, or of the class with guests; always 0 for a service
}

// --- Response types ---

/** Who cancelled a booking and when. Mirrors @pikslots/domain's BookingCancelledBy. */
export interface BookingCancellationResponse {
  at: string; // ISO 8601 UTC
  by: 'customer' | 'team' | null; // the customer from their booking link, or a team member from the dashboard; null when it wasn't recorded
  userId: string | null; // the team member who cancelled it; null when the customer did
}

export interface RegisterBookingResponse {
  message: 'success';
  id: string;
  bookingId: string;
}

export interface BookingItemResponse {
  id: string;
  bookingId: string;
  bookingStartTime: string;
  bookingEndTime: string;
  userId: string | null;
  serviceSnapshot: ServiceSnapshotResponse;
  serviceId: string;
  customerId: string;
  status: BookingStatus;
  notes: string | null;
  /** The customer's answers to the custom fields, when booked online. Empty otherwise. */
  customFieldAnswers: CustomFieldAnswer[];
  /** Where the booking's online payment stands; null when it has none. */
  paymentStatus: BookingPaymentStatus | null;
  cancellation: BookingCancellationResponse | null; // null unless the status is cancelled, and on bookings cancelled before this was recorded
}

export type FindAllBookingsByBusinessForUserResponse = BookingItemResponse[];

export type FindAllBookingsByBusinessForCustomerResponse = BookingItemResponse[];

export interface FindBookingByIdResponse {
  id: string;
  bookingId: string;
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceSnapshot: ServiceSnapshotResponse;
  serviceId: string;
  customerId: string;
  userId: string | null;
  status: BookingStatus;
  notes: string | null;
  customFieldAnswers: CustomFieldAnswer[];
  /** Where the booking's online payment stands; null when it has none. */
  paymentStatus: BookingPaymentStatus | null;
  cancellation: BookingCancellationResponse | null; // null unless the status is cancelled, and on bookings cancelled before this was recorded
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  deletedAt: string | null;
  deletedBy: string | null;
  isDeleted: boolean;
}

export interface EditBookingRequest {
  bookingStartTime: string;
  bookingEndTime: string;
  serviceId: string;
  customerId: string;
  userId: string;
  status?: BookingStatus; // left out, the status is kept. 'cancelled' emails the customer that the booking is cancelled; 'confirmed' on a pending or cancelled booking emails them a confirmation
  notes?: string;
  /** Email the customer about the changes. Defaults to true. */
  notifyCustomer?: boolean;
  ignoreAvailability?: boolean; // true moves the booking even outside the team member's working hours, or into their break or time off
  cost?: number; // price for this booking in minor units (cents); left out, the current price is kept. The duration always follows the booking's times
}

export interface EditBookingResponse {
  message: 'success';
}

export interface DeleteBookingResponse {
  message: 'success';
}
