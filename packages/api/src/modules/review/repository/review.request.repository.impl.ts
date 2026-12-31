import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  DEFAULT_BUSINESS_REVIEW_SETTINGS,
  REVIEW_SEND_AFTER_MAX_MINUTES,
  err,
  ok,
} from '@pikslots/domain';
import type {
  FindDueReviewRequestsQuery,
  FindReviewRequestCandidatesQuery,
  InfrastructureError,
  Result,
  ReviewRequestCandidate,
  ReviewRequestRepository,
} from '@pikslots/domain';
import { Kysely, sql } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';

const infrastructure = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

/** `Booking.labelKey` in SQL: the label in lower case with only its letters. */
const LABEL_KEY = sql<string>`regexp_replace(lower(coalesce(bookings.label, '')), '[^a-z]', '', 'g')`;

const { value: DEFAULT_VALUE, unit: DEFAULT_UNIT } =
  DEFAULT_BUSINESS_REVIEW_SETTINGS.sendAfter;

/** The business's `sendAfter` as a Postgres interval, e.g. '2 hours'. */
const SEND_AFTER = sql<string>`(
  coalesce(businesses.review_settings->'sendAfter'->>'value', ${String(DEFAULT_VALUE)})
  || ' ' ||
  coalesce(businesses.review_settings->'sendAfter'->>'unit', ${DEFAULT_UNIT})
)::interval`;

/** Reads and sets `bookings.review_requested_at`. See ReviewRequestRepository. */
@Injectable()
export class ReviewRequestRepositoryImpl implements ReviewRequestRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async claim(
    bookingId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const result = await this.db
        .updateTable('bookings')
        .set({ review_requested_at: new Date() })
        .where('id', '=', bookingId)
        .where('review_requested_at', 'is', null)
        .where('is_deleted', '=', false)
        .executeTakeFirst();
      return ok(Number(result.numUpdatedRows ?? 0) > 0);
    } catch (cause) {
      return err(
        infrastructure('Failed to claim booking for a review request', cause),
      );
    }
  }

  async claimAgain(
    bookingId: string,
    notAskedSince: Date,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const result = await this.db
        .updateTable('bookings')
        .set({ review_requested_at: new Date() })
        .where('id', '=', bookingId)
        .where((eb) =>
          eb.or([
            eb('review_requested_at', 'is', null),
            eb('review_requested_at', '<', notAskedSince),
          ]),
        )
        .executeTakeFirst();
      return ok(Number(result.numUpdatedRows ?? 0) > 0);
    } catch (cause) {
      return err(infrastructure('Failed to mark review request', cause));
    }
  }

  async release(bookingId: string): Promise<Result<void, InfrastructureError>> {
    try {
      await this.db
        .updateTable('bookings')
        .set({ review_requested_at: null })
        .where('id', '=', bookingId)
        .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to release review request', cause));
    }
  }

  async findDue(
    query: FindDueReviewRequestsQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>> {
    const lateBy = sql`make_interval(days => ${query.maxLateDays})`;
    try {
      // The outer window covers every business's wait, so the partial index on
      // (booking_end_time, id) narrows the scan before each business's own
      // wait is checked.
      const rows = await this.candidates({
        endedAfter: new Date(
          query.now.getTime() -
            (REVIEW_SEND_AFTER_MAX_MINUTES + query.maxLateDays * 24 * 60) *
              60_000,
        ),
        endedBefore: query.now,
        afterBookingId: query.afterBookingId,
        limit: query.limit,
      })
        .innerJoin('businesses', 'businesses.id', 'bookings.business_id')
        .where('businesses.is_deleted', '=', false)
        .where(
          sql<boolean>`(businesses.review_settings->>'sendReviewEmails')::boolean`,
        )
        .where(
          sql<boolean>`bookings.booking_end_time <= ${query.now}::timestamptz - ${SEND_AFTER}`,
        )
        .where(
          sql<boolean>`bookings.booking_end_time >= ${query.now}::timestamptz - ${SEND_AFTER} - ${lateBy}`,
        )
        .execute();
      return ok(rows.map(toCandidate));
    } catch (cause) {
      return err(
        infrastructure('Failed to find bookings due a review request', cause),
      );
    }
  }

  async findRequestableForBusiness(
    businessId: string,
    query: FindReviewRequestCandidatesQuery,
  ): Promise<Result<ReviewRequestCandidate[], InfrastructureError>> {
    try {
      const rows = await this.candidates(query)
        .where('bookings.business_id', '=', businessId)
        .execute();
      return ok(rows.map(toCandidate));
    } catch (cause) {
      return err(
        infrastructure('Failed to find bookings to request reviews for', cause),
      );
    }
  }

  async findLatestReviewableForEmail(
    businessId: string,
    email: string,
    now: Date,
  ): Promise<Result<ReviewRequestCandidate | null, InfrastructureError>> {
    try {
      const row = await this.reviewable()
        .innerJoin('customers', 'customers.id', 'bookings.customer_id')
        .select(['bookings.id', 'bookings.business_id'])
        .where('bookings.business_id', '=', businessId)
        .where('customers.business_id', '=', businessId)
        .where('customers.is_deleted', '=', false)
        .where(sql`lower(customers.email)`, '=', email.trim().toLowerCase())
        .where('bookings.booking_end_time', '<=', now)
        .orderBy('bookings.booking_end_time', 'desc')
        .limit(1)
        .executeTakeFirst();
      return ok(row ? toCandidate(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find a reviewable booking', cause));
    }
  }

  /** Bookings not deleted, not labelled Cancelled or No Show, and without a review. Mirrors Booking.isReviewable. */
  private reviewable() {
    return this.db
      .selectFrom('bookings')
      .where('bookings.is_deleted', '=', false)
      .where(LABEL_KEY, 'not in', [...Booking.NOT_REVIEWABLE_LABEL_KEYS])
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('reviews')
              .select('reviews.id')
              .whereRef('reviews.booking_id', '=', 'bookings.id'),
          ),
        ),
      );
  }

  /** Reviewable bookings not yet asked, ended in the window, one batch by id. */
  private candidates(query: FindReviewRequestCandidatesQuery) {
    let select = this.reviewable()
      .select(['bookings.id', 'bookings.business_id'])
      .where('bookings.review_requested_at', 'is', null)
      .where('bookings.booking_end_time', '>=', query.endedAfter)
      .where('bookings.booking_end_time', '<=', query.endedBefore);

    if (query.afterBookingId)
      select = select.where('bookings.id', '>', query.afterBookingId);

    return select.orderBy('bookings.id', 'asc').limit(query.limit);
  }
}

function toCandidate(row: {
  id: string;
  business_id: string;
}): ReviewRequestCandidate {
  return { bookingId: row.id, businessId: row.business_id };
}
