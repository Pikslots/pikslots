import { Review } from '@pikslots/domain';
import type { SecurityContext } from '../../../shared/security/context/security.context';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { ReviewRepositoryTestImpl } from '../repository/review.repository.fake.impl';
import { buildReview } from '../repository/review.test.data';
import { FindBusinessReviewsUseCaseImpl } from './find.business.reviews.usecase.impl';
import { FindPublishedReviewsUseCaseImpl } from './find.published.reviews.usecase.impl';
import { ReplyToReviewUseCaseImpl } from './reply.to.review.usecase.impl';
import { UpdateReviewStatusUseCaseImpl } from './update.review.status.usecase.impl';

/** Reviews of business-1 written a minute apart, oldest first. */
function seed(repository: ReviewRepositoryTestImpl, count: number): Review[] {
  const base = Date.parse('2026-06-01T10:00:00.000Z');
  for (let i = 0; i < count; i++) {
    const review = buildReview({
      id: `review-${String(i).padStart(2, '0')}`,
      bookingId: `booking-${i}`,
      rating: (i % 5) + 1,
      autoPublish: i % 2 === 0,
    });
    repository.reviews.push(
      Review.reconstitute({
        ...review.toProps(),
        createdAt: new Date(base + i * 60_000),
      }),
    );
  }
  return repository.reviews;
}

describe('managing reviews', () => {
  let reviews: ReviewRepositoryTestImpl;
  let securityContext: SecurityContext;

  beforeEach(() => {
    reviews = new ReviewRepositoryTestImpl();
    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };
  });

  describe('UpdateReviewStatusUseCaseImpl', () => {
    const useCase = () =>
      new UpdateReviewStatusUseCaseImpl(reviews, securityContext);

    it('publishes a pending review', async () => {
      reviews.reviews.push(buildReview());

      const result = await useCase().execute({
        id: 'review-1',
        status: 'published',
      });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.status).toBe('published');
      expect(reviews.reviews[0].status).toBe('published');
      expect(reviews.reviews[0].updatedBy).toBe('user-business-owner-1');
    });

    it('hides a published review', async () => {
      reviews.reviews.push(buildReview({ autoPublish: true }));

      const result = await useCase().execute({
        id: 'review-1',
        status: 'hidden',
      });

      expect(result.ok).toBe(true);
      expect(reviews.reviews[0].status).toBe('hidden');
    });

    it("refuses another business's review", async () => {
      reviews.reviews.push(buildReview({ businessId: 'business-2' }));

      const result = await useCase().execute({
        id: 'review-1',
        status: 'published',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
      expect(reviews.reviews[0].status).toBe('pending');
    });

    it('refuses a Standard team member', async () => {
      securityContext.role = 'Standard';
      reviews.reviews.push(buildReview());

      const result = await useCase().execute({
        id: 'review-1',
        status: 'published',
      });

      expect(result.ok).toBe(false);
    });

    it('returns review_not_found for an unknown review', async () => {
      const result = await useCase().execute({
        id: 'missing',
        status: 'hidden',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('review_not_found');
    });
  });

  describe('ReplyToReviewUseCaseImpl', () => {
    const useCase = () =>
      new ReplyToReviewUseCaseImpl(reviews, securityContext);

    it('saves a reply', async () => {
      reviews.reviews.push(buildReview());

      const result = await useCase().execute({
        id: 'review-1',
        reply: ' Thanks! ',
      });

      expect(result.ok).toBe(true);
      expect(reviews.reviews[0].replyText).toBe('Thanks!');
      expect(reviews.reviews[0].repliedBy).toBe('user-business-owner-1');
    });

    it('an empty reply removes it', async () => {
      reviews.reviews.push(buildReview());
      await useCase().execute({ id: 'review-1', reply: 'Thanks!' });

      const result = await useCase().execute({ id: 'review-1', reply: '' });

      expect(result.ok).toBe(true);
      expect(reviews.reviews[0].replyText).toBeNull();
    });

    it("refuses another business's review", async () => {
      reviews.reviews.push(buildReview({ businessId: 'business-2' }));

      const result = await useCase().execute({ id: 'review-1', reply: 'Hi' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    });
  });

  describe('FindBusinessReviewsUseCaseImpl', () => {
    const useCase = () =>
      new FindBusinessReviewsUseCaseImpl(reviews, securityContext);

    it('pages newest first until the last page', async () => {
      seed(reviews, 5);

      const first = await useCase().execute({
        businessId: 'business-1',
        limit: 2,
      });
      if (!first.ok) throw new Error('first page failed');
      expect(first.value.reviews.map((r) => r.id)).toEqual([
        'review-04',
        'review-03',
      ]);
      expect(first.value.nextCursor).not.toBeNull();

      const second = await useCase().execute({
        businessId: 'business-1',
        limit: 2,
        cursor: first.value.nextCursor,
      });
      if (!second.ok) throw new Error('second page failed');
      expect(second.value.reviews.map((r) => r.id)).toEqual([
        'review-02',
        'review-01',
      ]);

      const last = await useCase().execute({
        businessId: 'business-1',
        limit: 2,
        cursor: second.value.nextCursor,
      });
      if (!last.ok) throw new Error('last page failed');
      expect(last.value.reviews.map((r) => r.id)).toEqual(['review-00']);
      expect(last.value.nextCursor).toBeNull();
    });

    it('filters by status and counts every status', async () => {
      // even ids are published (ratings 1, 3, 5), odd ones pending
      seed(reviews, 5);

      const result = await useCase().execute({
        businessId: 'business-1',
        status: 'pending',
      });

      if (!result.ok) throw new Error('find failed');
      expect(result.value.reviews.every((r) => r.status === 'pending')).toBe(
        true,
      );
      expect(result.value.summary).toEqual({
        averageRating: 3,
        publishedCount: 3,
        pendingCount: 2,
        hiddenCount: 0,
        totalCount: 5,
      });
    });

    it('starts over on a cursor it did not make', async () => {
      seed(reviews, 3);

      const result = await useCase().execute({
        businessId: 'business-1',
        cursor: 'garbage',
      });

      if (!result.ok) throw new Error('find failed');
      expect(result.value.reviews).toHaveLength(3);
    });

    it('lets any team member of the business read them', async () => {
      securityContext.role = 'Standard';

      const result = await useCase().execute({ businessId: 'business-1' });

      expect(result.ok).toBe(true);
    });

    it("refuses another business's reviews", async () => {
      const result = await useCase().execute({ businessId: 'business-2' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    });
  });

  describe('FindPublishedReviewsUseCaseImpl', () => {
    const useCase = () =>
      new FindPublishedReviewsUseCaseImpl(
        new BusinessRepositoryTestImpl(),
        reviews,
      );

    it('returns only published reviews with their average', async () => {
      seed(reviews, 5);

      const result = await useCase().execute({
        businessSlug: 'alices-salon-and-spa',
      });

      if (!result.ok) throw new Error('find failed');
      expect(result.value.reviews.map((r) => r.id)).toEqual([
        'review-04',
        'review-02',
        'review-00',
      ]);
      expect(result.value.averageRating).toBe(3);
      expect(result.value.count).toBe(3);
    });

    it('returns business_not_found for an unknown slug', async () => {
      const result = await useCase().execute({ businessSlug: 'nobody' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('business_not_found');
    });
  });
});
