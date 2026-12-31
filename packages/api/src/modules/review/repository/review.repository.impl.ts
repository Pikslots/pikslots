import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  FindReviewsPageQuery,
  InfrastructureError,
  Result,
  Review,
  ReviewAlreadySubmittedError,
  ReviewNotFoundError,
  ReviewRepository,
  ReviewsPage,
  ReviewStatus,
  ReviewSummary,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { ReviewPersistenceMapper } from '../mappers/review.database.mapper';
import {
  decodeReviewCursor,
  encodeReviewCursor,
  roundAverage,
} from './review.cursor';

const infrastructure = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

/** Postgres unique_violation, raised by the one-review-per-booking constraint. */
function isUniqueViolation(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { code?: unknown }).code === '23505'
  );
}

@Injectable()
export class ReviewRepositoryImpl implements ReviewRepository {
  private readonly mapper = new ReviewPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    review: Review,
  ): Promise<Result<void, ReviewAlreadySubmittedError | InfrastructureError>> {
    try {
      await this.db
        .insertInto('reviews')
        .values(this.mapper.domainToPersistence(review))
        .execute();
      return ok(undefined);
    } catch (cause) {
      if (isUniqueViolation(cause))
        return err<ReviewAlreadySubmittedError>({
          kind: 'review_already_submitted',
          bookingId: review.bookingId,
          message: 'This booking has already been reviewed',
          timestamp: new Date(),
        });
      return err(infrastructure('Failed to save review', cause));
    }
  }

  async findById(
    id: string,
  ): Promise<Result<Review | null, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('reviews')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();
      return ok(row ? this.mapper.persistenceToDomain(row) : null);
    } catch (cause) {
      return err(infrastructure('Failed to find review by id', cause));
    }
  }

  async existsForBooking(
    bookingId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('reviews')
        .select('id')
        .where('booking_id', '=', bookingId)
        .executeTakeFirst();
      return ok(row !== undefined);
    } catch (cause) {
      return err(infrastructure('Failed to check for a review', cause));
    }
  }

  async update(
    review: Review,
  ): Promise<Result<void, ReviewNotFoundError | InfrastructureError>> {
    try {
      const result = await this.db
        .updateTable('reviews')
        .set(this.mapper.domainToPersistence(review))
        .where('id', '=', review.id)
        .executeTakeFirst();

      if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0))
        return err<ReviewNotFoundError>({
          kind: 'review_not_found',
          by: 'id',
          value: review.id,
          message: `Review not found for id: ${review.id}`,
          timestamp: new Date(),
        });

      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to update review', cause));
    }
  }

  async findPage(
    query: FindReviewsPageQuery,
  ): Promise<Result<ReviewsPage, InfrastructureError>> {
    try {
      const cursor = decodeReviewCursor(query.cursor);

      let select = this.db
        .selectFrom('reviews')
        .selectAll()
        .where('business_id', '=', query.businessId)
        .where('is_deleted', '=', false);

      if (query.status) select = select.where('status', '=', query.status);

      if (cursor)
        select = select.where((eb) =>
          eb(
            eb.refTuple('created_at', 'id'),
            '<',
            eb.tuple(cursor.createdAt, cursor.id),
          ),
        );

      // one extra row tells whether there is another page
      const rows = await select
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(query.limit + 1)
        .execute();

      const pageRows = rows.slice(0, query.limit);
      const last = pageRows.at(-1);

      return ok({
        reviews: pageRows.map((row) => this.mapper.persistenceToDomain(row)),
        nextCursor:
          rows.length > query.limit && last
            ? encodeReviewCursor({ createdAt: last.created_at, id: last.id })
            : null,
      });
    } catch (cause) {
      return err(infrastructure('Failed to find reviews', cause));
    }
  }

  async summarize(
    businessId: string,
  ): Promise<Result<ReviewSummary, InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('reviews')
        .select((eb) => [
          'status',
          eb.fn.countAll<string>().as('count'),
          eb.fn.avg<string | null>('rating').as('average'),
        ])
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .groupBy('status')
        .execute();

      const byStatus = new Map<
        ReviewStatus,
        { count: number; average: number | null }
      >(
        rows.map((row) => [
          row.status,
          {
            count: Number(row.count),
            average: row.average === null ? null : Number(row.average),
          },
        ]),
      );
      const count = (status: ReviewStatus) => byStatus.get(status)?.count ?? 0;

      return ok({
        averageRating: roundAverage(byStatus.get('published')?.average ?? null),
        publishedCount: count('published'),
        pendingCount: count('pending'),
        hiddenCount: count('hidden'),
        totalCount: count('published') + count('pending') + count('hidden'),
      });
    } catch (cause) {
      return err(infrastructure('Failed to summarize reviews', cause));
    }
  }
}
