import {
  Booking,
  Business,
  DEFAULT_BUSINESS_REVIEW_SETTINGS,
  Review,
} from '@pikslots/domain';
import type {
  BookingProps,
  BusinessReviewSettings,
  CreateReviewInput,
} from '@pikslots/domain';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { BUSINESS_TEST_DATA } from '../../business/repository/business.fake.data';
import { deriveSigningKey } from 'src/shared/security/signing/signing.key';
import {
  TEST_SIGNING_SECRET,
  testSigningKeys,
} from 'src/shared/security/signing/signing.key.testing';
import { ReviewTokenService } from '../token/review.token.service';

export const REVIEW_TEST_SECRET = deriveSigningKey(
  TEST_SIGNING_SECRET,
  'review',
); // the key reviewTokenService() signs with

export function reviewTokenService(): ReviewTokenService {
  return new ReviewTokenService(testSigningKeys());
}

/**
 * A booking of business-1 by customer-1 (Alice Walker), labelled Completed,
 * that ended two hours ago. Customer and business come from the shared
 * customer and business test data.
 */
export function completedBooking(
  overrides: Partial<BookingProps> = {},
): Booking {
  const end = new Date(Date.now() - 2 * 60 * 60_000);
  const start = new Date(end.getTime() - 45 * 60_000);
  return Booking.reconstitute({
    id: 'booking-review-1',
    bookingId: 'BKREVIEW1',
    bookingDate: start.toISOString().slice(0, 10),
    bookingStartTime: start.toISOString(),
    bookingEndTime: end.toISOString(),
    businessId: 'business-1',
    serviceId: 'service-haircut-1',
    userId: 'user-standard-1',
    customerId: 'customer-1',
    serviceSnapshot: {
      title: 'Haircut',
      durationInMins: 45,
      cost: 2500,
      colorCode: '#F54927',
    },
    label: 'Completed',
    notes: null,
    customFieldAnswers: [],
    createdAt: start,
    createdBy: 'user-standard-1',
    updatedAt: start,
    updatedBy: 'user-standard-1',
    deletedAt: null,
    deletedBy: null,
    isDeleted: false,
    ...overrides,
  });
}

export function buildReview(
  overrides: Partial<CreateReviewInput> = {},
): Review {
  const result = Review.create({
    id: 'review-1',
    businessId: 'business-1',
    bookingId: 'booking-review-1',
    customerId: 'customer-1',
    customerName: 'Alice Walker',
    serviceTitle: 'Haircut',
    bookingStartTime: '2026-06-16T15:00:00.000Z',
    rating: 5,
    comment: 'Great',
    autoPublish: false,
    ...overrides,
  });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

/** Puts these bookings in the shared booking test data until `restore` runs. */
export function useBookings(...bookings: Booking[]): () => void {
  const original = [...BOOKING_TEST_DATA];
  BOOKING_TEST_DATA.push(...bookings);
  return () => {
    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...original);
  };
}

/** Sets a test business's review settings until `restore` runs; the rest stay at their defaults. */
export function useReviewSettings(
  businessId: string,
  settings: Partial<BusinessReviewSettings>,
): () => void {
  const reviewSettings = { ...DEFAULT_BUSINESS_REVIEW_SETTINGS, ...settings };
  const original = [...BUSINESS_TEST_DATA];
  const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === businessId);
  const business: Business = BUSINESS_TEST_DATA[index];
  BUSINESS_TEST_DATA[index] = business.updateReviewSettings({
    reviewSettings,
    updatedBy: 'test',
  });
  return () => {
    BUSINESS_TEST_DATA.length = 0;
    BUSINESS_TEST_DATA.push(...original);
  };
}
