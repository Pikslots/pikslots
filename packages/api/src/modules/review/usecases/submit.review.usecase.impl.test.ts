import * as jwt from 'jsonwebtoken';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { CustomerRepositoryTestImpl } from '../../customer/repository/customer.repository.fake.impl';
import { ReviewRepositoryTestImpl } from '../repository/review.repository.fake.impl';
import {
  completedBooking,
  REVIEW_TEST_SECRET,
  reviewTokenService,
  useBookings,
  useReviewSettings,
} from '../repository/review.test.data';
import type { ReviewTokenService } from '../token/review.token.service';
import { FindReviewLinkUseCaseImpl } from './find.review.link.usecase.impl';
import { ReviewLinkLoader } from './review.link.loader';
import { SubmitReviewUseCaseImpl } from './submit.review.usecase.impl';

let nextId = 0;
jest.mock('uuid', () => ({ v7: () => `review-${++nextId}` }));

describe('review links', () => {
  let tokens: ReviewTokenService;
  let reviews: ReviewRepositoryTestImpl;
  let dispatch: jest.Mock;
  let submit: SubmitReviewUseCaseImpl;
  let findLink: FindReviewLinkUseCaseImpl;
  const restores: Array<() => void> = [];

  const tokenFor = (
    bookingId = 'booking-review-1',
    businessId = 'business-1',
  ) => tokens.sign({ bookingId, businessId });

  beforeEach(() => {
    tokens = reviewTokenService();
    reviews = new ReviewRepositoryTestImpl();
    dispatch = jest.fn().mockResolvedValue(undefined);
    const loader = new ReviewLinkLoader(
      tokens,
      new BookingRepositoryTestImpl(),
      new BusinessRepositoryTestImpl(),
      new CustomerRepositoryTestImpl(),
    );
    submit = new SubmitReviewUseCaseImpl(loader, reviews, {
      dispatch,
    } as never);
    findLink = new FindReviewLinkUseCaseImpl(loader, reviews);
    restores.push(useBookings(completedBooking()));
  });

  afterEach(() => {
    while (restores.length) restores.pop()!();
  });

  describe('SubmitReviewUseCaseImpl', () => {
    it('saves a pending review when auto-publish is off', async () => {
      const result = await submit.execute({
        token: tokenFor(),
        rating: 4,
        comment: 'Nice',
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.status).toBe('pending');
      expect(result.value.customerName).toBe('Alice Walker');
      expect(result.value.serviceTitle).toBe('Haircut');
      expect(reviews.reviews).toHaveLength(1);
    });

    it('publishes straight away when the business auto-publishes', async () => {
      restores.push(
        useReviewSettings('business-1', {
          sendReviewEmails: false,
          autoPublish: true,
        }),
      );

      const result = await submit.execute({
        token: tokenFor(),
        rating: 5,
        comment: '',
      });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.status).toBe('published');
    });

    it('notifies the business about the new review', async () => {
      await submit.execute({ token: tokenFor(), rating: 5, comment: 'Great' });

      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          businessId: 'business-1',
          title: 'New review',
          message: 'Alice W. left 5 stars for Haircut.',
        }),
      );
    });

    it('refuses a second review for the same booking', async () => {
      await submit.execute({ token: tokenFor(), rating: 5, comment: '' });

      const result = await submit.execute({
        token: tokenFor(),
        rating: 1,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.error.kind).toBe('review_already_submitted');
      expect(reviews.reviews).toHaveLength(1);
    });

    it('refuses an expired link', async () => {
      const expired = jwt.sign(
        {
          bookingId: 'booking-review-1',
          businessId: 'business-1',
          purpose: 'review',
        },
        REVIEW_TEST_SECRET,
        { expiresIn: -1 },
      );

      const result = await submit.execute({
        token: expired,
        rating: 5,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('review_link_invalid');
        expect((result.error as { reason: string }).reason).toBe('expired');
      }
    });

    it('refuses a link whose booking belongs to another business', async () => {
      const result = await submit.execute({
        token: tokenFor('booking-review-1', 'business-2'),
        rating: 5,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('review_link_invalid');
    });

    it('refuses a booking that is now labelled Cancelled', async () => {
      restores.push(
        useBookings(
          completedBooking({ id: 'booking-review-2', label: 'Cancelled' }),
        ),
      );

      const result = await submit.execute({
        token: tokenFor('booking-review-2'),
        rating: 5,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('booking_not_reviewable');
    });

    it('refuses a deleted booking', async () => {
      restores.push(
        useBookings(
          completedBooking({ id: 'booking-review-3', isDeleted: true }),
        ),
      );

      const result = await submit.execute({
        token: tokenFor('booking-review-3'),
        rating: 5,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('review_link_invalid');
    });

    it('refuses a rating out of range', async () => {
      const result = await submit.execute({
        token: tokenFor(),
        rating: 6,
        comment: '',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
    });
  });

  describe('FindReviewLinkUseCaseImpl', () => {
    it('describes the booking the link is for', async () => {
      const result = await findLink.execute({ token: tokenFor() });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toMatchObject({
        businessSlug: 'alices-salon-and-spa',
        serviceTitle: 'Haircut',
        timeZone: 'America/Chicago',
        customerFirstName: 'Alice',
        alreadyReviewed: false,
      });
    });

    it('says when the booking was already reviewed', async () => {
      await submit.execute({ token: tokenFor(), rating: 5, comment: '' });

      const result = await findLink.execute({ token: tokenFor() });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.alreadyReviewed).toBe(true);
    });

    it('refuses text that is not a link token', async () => {
      const result = await findLink.execute({ token: 'nope' });

      expect(result.ok).toBe(false);
    });
  });
});
