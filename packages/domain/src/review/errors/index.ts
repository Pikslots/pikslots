import type { ErrorShape } from '../../shared';

/** No review was found for the given id. @example { kind: 'review_not_found', by: 'id', value: '...' } */
export type ReviewNotFoundError = ErrorShape & {
  kind: 'review_not_found';
  by: 'id';
  value: string;
};

/**
 * A review link can't be used: it has expired, or it was never valid (tampered
 * with, signed for something else, or its booking now belongs elsewhere).
 * @example { kind: 'review_link_invalid', reason: 'expired', message: 'This review link has expired' }
 */
export type ReviewLinkInvalidError = ErrorShape & {
  kind: 'review_link_invalid';
  reason: 'expired' | 'invalid';
};

/** The booking already has a review: each booking gets one. */
export type ReviewAlreadySubmittedError = ErrorShape & {
  kind: 'review_already_submitted';
  bookingId: string;
};

/** The booking can't be reviewed: it hasn't ended, was deleted, or is labelled Cancelled or No Show. */
export type BookingNotReviewableError = ErrorShape & {
  kind: 'booking_not_reviewable';
  bookingId: string;
};
