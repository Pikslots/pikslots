import { err, ok } from '@pikslots/domain';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { CustomerRepositoryTestImpl } from '../../customer/repository/customer.repository.fake.impl';
import { ReviewRepositoryTestImpl } from '../repository/review.repository.fake.impl';
import { ReviewRequestRepositoryTestImpl } from '../repository/review.request.repository.fake.impl';
import {
  buildReview,
  completedBooking,
  reviewTokenService,
  useBookings,
  useReviewSettings,
} from '../repository/review.test.data';
import type { SendEmailOptions } from '../../../shared/email/pikslot.email.service';
import { ReviewRequestProcessor } from './review.request.processor';

type QueuedJob = { name: string; data: unknown; opts: unknown };

jest.mock('uuid', () => ({ v7: () => 'mock-id' }));

describe('ReviewRequestProcessor', () => {
  let reviews: ReviewRequestRepositoryTestImpl;
  let reviewRepository: ReviewRepositoryTestImpl;
  let queue: { addBulk: jest.Mock<Promise<void>, [QueuedJob[]]> };
  let sendEmail: jest.Mock<
    Promise<unknown>,
    [SendEmailOptions<'review-request'>]
  >;
  let dispatch: jest.Mock;
  let processor: ReviewRequestProcessor;
  const restores: Array<() => void> = [];

  beforeEach(() => {
    reviews = new ReviewRequestRepositoryTestImpl();
    reviewRepository = new ReviewRepositoryTestImpl();
    queue = {
      addBulk: jest
        .fn<Promise<void>, [QueuedJob[]]>()
        .mockResolvedValue(undefined),
    };
    sendEmail = jest
      .fn<Promise<unknown>, [SendEmailOptions<'review-request'>]>()
      .mockResolvedValue(ok(undefined));
    dispatch = jest.fn().mockResolvedValue(undefined);
    processor = new ReviewRequestProcessor(
      new BookingRepositoryTestImpl(),
      new BusinessRepositoryTestImpl(),
      new CustomerRepositoryTestImpl(),
      reviewRepository,
      reviews,
      queue as never,
      reviewTokenService(),
      { sendEmail } as never,
      { dispatch } as never,
      { get: jest.fn(() => 'http://localhost:5173') } as never,
    );
    restores.push(
      useBookings(completedBooking()),
      useReviewSettings('business-1', {
        sendReviewEmails: true,
        autoPublish: false,
      }),
    );
  });

  afterEach(() => {
    while (restores.length) restores.pop()!();
  });

  const send = (
    source: 'schedule' | 'business' | 'customer' = 'schedule',
    bookingId = 'booking-review-1',
  ) => processor.send({ bookingId, source });

  describe('sending a review request', () => {
    it('emails the customer a link to the review page and marks the booking asked', async () => {
      await send();

      expect(sendEmail).toHaveBeenCalledTimes(1);
      const [options] = sendEmail.mock.calls[0];
      expect(options.to).toBe('alice.walker@example.com');
      expect(options.template).toBe('review-request');
      expect(options.context.firstName).toBe('Alice');
      expect(options.context.reviewUrl).toMatch(
        /^http:\/\/alices-salon-and-spa\.localhost:5173\/review\?token=/,
      );
      expect(options.context.ratingUrls).toHaveLength(5);
      expect(options.context.ratingUrls[4]).toMatch(/&rating=5$/);
      expect(reviews.requested.has('booking-review-1')).toBe(true);
    });

    it('sends once when two jobs run for the same booking', async () => {
      await send('schedule');
      await send('business');

      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it("doesn't send a scheduled email once the business turns them off", async () => {
      restores.push(
        useReviewSettings('business-1', {
          sendReviewEmails: false,
          autoPublish: false,
        }),
      );

      await send('schedule');

      expect(sendEmail).not.toHaveBeenCalled();
      expect(reviews.requested.has('booking-review-1')).toBe(false);
    });

    it('sends "Request reviews" emails whatever the setting', async () => {
      restores.push(
        useReviewSettings('business-1', {
          sendReviewEmails: false,
          autoPublish: false,
        }),
      );

      await send('business');

      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it('sends again when the customer asks for the link', async () => {
      reviews.requested.add('booking-review-1');

      await send('customer');

      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it('sends once when the customer asks moments after another request', async () => {
      await send('business');
      await send('customer');

      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it('asks about a past booking whatever its status, unless the visit did not happen', async () => {
      restores.push(
        useBookings(
          completedBooking({ id: 'booking-review-2', status: 'confirmed' }),
        ),
      );

      await send('schedule', 'booking-review-2');

      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    it('skips a booking that already has a review', async () => {
      reviewRepository.reviews.push(buildReview());

      await send();

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('skips a booking that was a no-show', async () => {
      restores.push(
        useBookings(
          completedBooking({ id: 'booking-review-2', status: 'no_show' }),
        ),
      );

      await send('schedule', 'booking-review-2');

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('marks a customer without an email as asked without sending', async () => {
      restores.push(
        useBookings(
          completedBooking({
            id: 'booking-review-3',
            customerId: 'customer-3',
          }),
        ),
      );

      await send('schedule', 'booking-review-3');

      expect(sendEmail).not.toHaveBeenCalled();
      expect(reviews.requested.has('booking-review-3')).toBe(true);
    });

    it('undoes the claim and throws when the email fails, so a retry can send it', async () => {
      sendEmail.mockResolvedValue(err({ message: 'smtp down' }));

      await expect(send()).rejects.toThrow('smtp down');

      expect(reviews.requested.has('booking-review-1')).toBe(false);
    });
  });

  describe('"Request reviews"', () => {
    const add = (bookingId: string, businessId = 'business-1', hoursAgo = 24) =>
      reviews.bookings.push({
        bookingId,
        businessId,
        endedAt: new Date(Date.now() - hoursAgo * 60 * 60_000),
        customerEmail: null,
        sendReviewEmails: false,
      });

    it("queues a request for each of the business's recent bookings and says how many", async () => {
      add('booking-a');
      add('booking-b');
      add('booking-other', 'business-2');
      add('booking-too-old', 'business-1', 31 * 24);

      await processor.requestAll({
        businessId: 'business-1',
        requestedBy: 'user-business-owner-1',
      });

      const jobs = queue.addBulk.mock.calls[0][0];
      expect(jobs.map((job) => job.data)).toEqual([
        { bookingId: 'booking-a', source: 'business' },
        { bookingId: 'booking-b', source: 'business' },
      ]);
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-business-owner-1',
          title: 'Review requests sent',
          message: 'Asking 2 customers for a review.',
        }),
      );
    });

    it('says so when there is no one to ask', async () => {
      await processor.requestAll({
        businessId: 'business-1',
        requestedBy: 'user-business-owner-1',
      });

      expect(queue.addBulk).not.toHaveBeenCalled();
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'No one to ask for a review' }),
      );
    });
  });
});
