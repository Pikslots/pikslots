import type { BaseErrorResponse } from '../base.types';
import type { BookingPaymentStatus } from '../payment-transactions';
import type { CustomFieldAnswer } from '../business/value-objects';

// --- Shared value types ---

export interface ServiceSnapshotResponse {
  title: string;
  durationInMins: number;
  cost: number;
  colorCode: string;
}

// --- Request types ---

export interface ServiceSnapshotRequest {
  title: string;
  durationInMins: number;
  cost: number;
  colorCode: string;
}

export interface RegisterBookingRequest {
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceId: string;
  userId: string;
  customerId: string;
  serviceSnapshot: ServiceSnapshotRequest;
  label?: string;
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

// --- Response types ---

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
  label: string | null;
  notes: string | null;
  /** The customer's answers to the custom fields, when booked online. Empty otherwise. */
  customFieldAnswers: CustomFieldAnswer[];
  /** Where the booking's online payment stands; null when it has none. */
  paymentStatus: BookingPaymentStatus | null;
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
  label: string | null;
  notes: string | null;
  customFieldAnswers: CustomFieldAnswer[];
  /** Where the booking's online payment stands; null when it has none. */
  paymentStatus: BookingPaymentStatus | null;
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
  label?: string;
  notes?: string;
  /** Email the customer about the changes. Defaults to true. */
  notifyCustomer?: boolean;
  ignoreAvailability?: boolean; // true moves the booking even outside the team member's working hours, or into their break or time off
  /** Price for this booking in minor units (cents). Left out, the current price is kept. */
  cost?: number;
  /** Duration for this booking in minutes. Left out, the current duration is kept. */
  durationInMins?: number;
}

export interface EditBookingResponse {
  message: 'success';
}

export interface DeleteBookingResponse {
  message: 'success';
}
