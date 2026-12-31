import type { CheckoutPaymentResponse } from '../payment-transactions';
import type {
  BookingContactFields,
  BusinessAnalytics,
  BookingCustomization,
  BookingLabelOverrides,
  BookingPolicies,
  BookingSetup,
  BrandAppearanceDetails,
  BrandDetails,
  BusinessContactDetails,
  BusinessHours,
  BusinessLinks,
  LocationDetails,
} from '../business';

// _________Responses__________________________________________

export interface BusinessDetails {
  id: string;
  name: string;
  slug: string;
  about: string;
  onlineBookingEnabled: boolean;
  brandDetail: BrandDetails;
  brandApperanceDetails: BrandAppearanceDetails;
  bookingPolicies: BookingPolicies;
  locationDetails: LocationDetails;
  bookingSetup: BookingSetup;
  bookingContactFields: BookingContactFields;
  bookingCustomization: BookingCustomization;
  bookingLabelOverrides: BookingLabelOverrides;
  businessHours: BusinessHours;
  businessLinks: BusinessLinks;
  contactDetails: BusinessContactDetails;
  /** Both fields are empty when analytics are off; `scriptUrl` is the script to load. */
  analytics: BusinessAnalytics;
}
export interface Service {
  id: string;
  title: string;
  description: string;
  serviceAvatar: string;
  durationInMins: number;
  bufferTimeInMins: number;
  cost: number;
  isHiddenFromBookingPage: boolean;
  colorCode: string;
}

export interface ServiceGroups {
  id: string;
  name: string;
  services: Service[];
}

export type ServicesDetails = {
  groups: ServiceGroups[];
  services: Service[];
};

export interface TeamMemberDetails {
  id: string;
  username: string;
  name: { firstName: string; lastName: string };
  avatarUrl: string | null;
  role: string;
  serviceIds: string[] | null;
}

export interface PublicClass {
  id: string;
  title: string;
  description: string;
  images: string[];
  durationInMins: number;
  seats: number;
  cost: number;
  colorCode: string;
  isHiddenFromBookingPage: boolean;
}

export interface PublicClassGroup {
  id: string;
  name: string;
  classes: PublicClass[];
}

/** Only classes with at least one upcoming session are listed. */
export type ClassesDetails = {
  groups: PublicClassGroup[];
  classes: PublicClass[];
};

export interface PublicBookingPageDetails {
  business: BusinessDetails;
  services: ServicesDetails;
  classes: ClassesDetails;
  teamMembers: TeamMemberDetails[];
}

// --- Public class booking ---

/** One bookable run of a class. The guest list is never exposed. */
export interface PublicClassSession {
  id: string;
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  cost: number;
  durationInMins: number;
  seats: number;
  seatsLeft: number;
  provider: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  };
}

export interface PublicClassSessionsResponse {
  class: PublicClass;
  sessions: PublicClassSession[];
}

export interface RegisterPublicClassBookingRequest {
  businessId: string;
  classSessionId: string;
  contact: PublicBookingContact;
  termsAccepted?: boolean;
  /** When payment is optional: whether the customer chose to pay now. Ignored otherwise. */
  payNow?: boolean;
}

export interface RegisterPublicClassBookingResponse {
  message: 'success';
  bookingRef: string; // the guest's own reference, e.g. "BK3KX9M2P"
  sessionRef: string;
  /** Set when the booking takes an online payment: show the Pay step. */
  payment: CheckoutPaymentResponse | null;
}

// --- Public booking (unauthenticated guest) ---

export interface PublicBookingContact {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  customFields?: Record<string, string>;
}

export interface RegisterPublicBookingRequest {
  businessId: string;
  serviceId: string;
  userId: string;
  bookingStartTime: string; // ISO 8601 UTC. Must be a slot the free slots endpoint offers.
  bookingEndTime?: string; // ignored: the end follows from the service's duration
  contact: PublicBookingContact;
  termsAccepted?: boolean;
  /** When payment is optional: whether the customer chose to pay now. Ignored otherwise. */
  payNow?: boolean;
}

export interface RegisterPublicBookingResponse {
  message: 'success';
  bookingId: string; // human-readable reference e.g. "BK3KX9M2P"
  /** Set when the booking takes an online payment: show the Pay step. */
  payment: CheckoutPaymentResponse | null;
}
