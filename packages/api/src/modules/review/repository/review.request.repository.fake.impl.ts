import { ok, reviewSendAfterMinutes } from '@pikslots/domain';
import type {
  FindDueReviewRequestsQuery,
  FindReviewRequestCandidatesQuery,
  InfrastructureError,
  Result,
  ReviewRequestCandidate,
  ReviewRequestRepository,
  ReviewSendAfter,
} from '@pikslots/domain';

/** A booking the fake knows about, with what the real queries filter on. */
export interface FakeReviewableBooking extends ReviewRequestCandidate {
  endedAt: Date;
  customerEmail: string | null;
  /** The business's review email setting. */
  sendReviewEmails: boolean;
  /** The business's wait after the booking; 1 hour when left out. */
  sendAfter?: ReviewSendAfter;
  reviewed?: boolean;
}

/**
 * In-memory ReviewRequestRepository. Tests add the reviewable bookings they
 * need to `bookings`; `requested` holds the ones marked as asked.
 */
export class ReviewRequestRepositoryTestImpl implements ReviewRequestRepository {
  readonly bookings: FakeReviewableBooking[] = [];
  readonly requested = new Set<string>();
  readonly requestedAt = new Map<string, Date>(); // when each was last asked; a test that adds to `requested` directly leaves it out, as if asked long ago

  async claim(
    bookingId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve();
    if (this.requested.has(bookingId)) return ok(false);
    this.requested.add(bookingId);
    this.requestedAt.set(bookingId, new Date());
    return ok(true);
  }

  async claimAgain(
    bookingId: string,
    notAskedSince: Date,
  ): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve();
    const askedAt = this.requestedAt.get(bookingId);
    if (askedAt && askedAt.getTime() >= notAskedSince.getTime())
      return ok(false);
    this.requested.add(bookingId);
    this.requestedAt.set(bookingId, new Date());
    return ok(true);
  }

  async release(bookingId: string): Promise<Result<void, InfrastructureError>> {
    await Promise.resolve();
    this.requested.delete(bookingId);
    return ok(undefined);
  }

  async findDue(
    query: FindDueReviewRequestsQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>> {
    await Promise.resolve();
    const now = query.now.getTime();
    const window = {
      endedAfter: new Date(0),
      endedBefore: query.now,
      afterBookingId: query.afterBookingId,
      limit: query.limit,
    };
    return ok(
      this.window(window, (b) => {
        const sendAt =
          b.endedAt.getTime() +
          reviewSendAfterMinutes(b.sendAfter ?? { value: 1, unit: 'hours' }) *
            60_000;
        return (
          b.sendReviewEmails &&
          sendAt <= now &&
          now - sendAt <= query.maxLateDays * 24 * 60 * 60_000
        );
      }),
    );
  }

  async findRequestableForBusiness(
    businessId: string,
    query: FindReviewRequestCandidatesQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>> {
    await Promise.resolve();
    return ok(this.window(query, (b) => b.businessId === businessId));
  }

  async findLatestReviewableForEmail(
    businessId: string,
    email: string,
    now: Date,
  ): Promise<Result<ReviewRequestCandidate | null, InfrastructureError>> {
    await Promise.resolve();
    const match = this.bookings
      .filter(
        (b) =>
          b.businessId === businessId &&
          !b.reviewed &&
          b.customerEmail?.toLowerCase() === email.trim().toLowerCase() &&
          b.endedAt.getTime() <= now.getTime(),
      )
      .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime())[0];
    return ok(match ? pick(match) : null);
  }

  private window(
    query: FindReviewRequestCandidatesQuery,
    include: (booking: FakeReviewableBooking) => boolean,
  ): ReviewRequestCandidate[] {
    return this.bookings
      .filter(
        (b) =>
          include(b) &&
          !b.reviewed &&
          !this.requested.has(b.bookingId) &&
          b.endedAt.getTime() >= query.endedAfter.getTime() &&
          b.endedAt.getTime() <= query.endedBefore.getTime() &&
          (!query.afterBookingId || b.bookingId > query.afterBookingId),
      )
      .sort((a, b) => a.bookingId.localeCompare(b.bookingId))
      .slice(0, query.limit)
      .map(pick);
  }
}

function pick(booking: FakeReviewableBooking): ReviewRequestCandidate {
  return { bookingId: booking.bookingId, businessId: booking.businessId };
}
