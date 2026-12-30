import type { InfrastructureError, Result } from '../../shared';

/** A booking whose customer can be asked for a review. */
export interface ReviewRequestCandidate {
  bookingId: string;
  businessId: string;
}

/** Reviewable bookings (not labelled Cancelled or No Show) that ended in [endedAfter, endedBefore], read by booking id. */
export interface FindReviewRequestCandidatesQuery {
  endedAfter: Date;
  endedBefore: Date;
  /** The last booking id of the previous batch; leave out for the first. */
  afterBookingId?: string | null;
  limit: number;
}

/**
 * Bookings due a review email at `now`: each business's `sendAfter` has passed
 * since the booking ended, by no more than `maxLateDays`. Read by booking id.
 */
export interface FindDueReviewRequestsQuery {
  now: Date;
  /** How long past its send time a booking is still emailed. */
  maxLateDays: number;
  /** The last booking id of the previous batch; leave out for the first. */
  afterBookingId?: string | null;
  limit: number;
}

/**
 * Which bookings have had a review request, kept in `bookings.review_requested_at`.
 * Every sender claims a booking before emailing, so a customer is asked once even
 * when the scheduler and the "Request reviews" button run at the same time.
 */
export interface ReviewRequestRepository {
  /** Marks the booking as asked. True only for the call that changed it. */
  claim(bookingId: string): Promise<Result<boolean, InfrastructureError>>;
  /**
   * Marks the booking as asked again, for a customer who asks for the link
   * themselves. False when it was already asked at or after `notAskedSince`,
   * so two requests moments apart send one email.
   */
  claimAgain(bookingId: string, notAskedSince: Date): Promise<Result<boolean, InfrastructureError>>;
  /** Undoes a claim, so a failed email can be sent again. */
  release(bookingId: string): Promise<Result<void, InfrastructureError>>;

  /**
   * Candidates not yet asked and without a review, across businesses that have
   * review emails turned on, whose business's wait after the booking has passed.
   * Used by the scheduler.
   */
  findDue(
    query: FindDueReviewRequestsQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>>;

  /** The same for one business, whatever its setting. Used by "Request reviews". */
  findRequestableForBusiness(
    businessId: string,
    query: FindReviewRequestCandidatesQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>>;

  /**
   * The most recent ended, reviewable booking without a review, for a
   * customer of this business with this email (case ignored). Asked or not.
   */
  findLatestReviewableForEmail(
    businessId: string,
    email: string,
    now: Date,
  ): Promise<Result<ReviewRequestCandidate | null, InfrastructureError>>;
}

export const IReviewRequestRepository = Symbol('IReviewRequestRepository');
