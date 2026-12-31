import type { SecurityContext } from '../../../shared/security/context/security.context';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { ReviewRequestRepositoryTestImpl } from '../repository/review.request.repository.fake.impl';
import { RequestBusinessReviewsUseCaseImpl } from './request.business.reviews.usecase.impl';
import { RequestReviewLinkUseCaseImpl } from './request.review.link.usecase.impl';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60_000);

describe('RequestReviewLinkUseCaseImpl', () => {
  let requests: ReviewRequestRepositoryTestImpl;
  let queue: { add: jest.Mock };
  let useCase: RequestReviewLinkUseCaseImpl;

  beforeEach(() => {
    requests = new ReviewRequestRepositoryTestImpl();
    queue = { add: jest.fn().mockResolvedValue(undefined) };
    useCase = new RequestReviewLinkUseCaseImpl(
      new BusinessRepositoryTestImpl(),
      requests,
      queue as never,
    );
    requests.bookings.push(
      {
        bookingId: 'booking-old',
        businessId: 'business-1',
        endedAt: hoursAgo(48),
        customerEmail: 'alice@example.com',
        sendReviewEmails: false,
      },
      {
        bookingId: 'booking-latest',
        businessId: 'business-1',
        endedAt: hoursAgo(3),
        customerEmail: 'alice@example.com',
        sendReviewEmails: false,
      },
    );
  });

  it("emails a link for the customer's latest reviewable booking", async () => {
    const result = await useCase.execute({
      businessSlug: 'alices-salon-and-spa',
      email: ' Alice@Example.com ',
    });

    expect(result.ok).toBe(true);
    expect(queue.add).toHaveBeenCalledWith('review.request.send', {
      bookingId: 'booking-latest',
      source: 'customer',
    });
  });

  it('sends a link even when the booking was already asked', async () => {
    requests.requested.add('booking-latest');

    await useCase.execute({
      businessSlug: 'alices-salon-and-spa',
      email: 'alice@example.com',
    });

    expect(queue.add).toHaveBeenCalledTimes(1);
  });

  it('succeeds without sending anything for an unknown email', async () => {
    const result = await useCase.execute({
      businessSlug: 'alices-salon-and-spa',
      email: 'stranger@example.com',
    });

    expect(result.ok).toBe(true);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("doesn't use another business's customers", async () => {
    const result = await useCase.execute({
      businessSlug: 'momentum-fitness',
      email: 'alice@example.com',
    });

    expect(result.ok).toBe(true);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('returns business_not_found for an unknown slug', async () => {
    const result = await useCase.execute({
      businessSlug: 'nobody',
      email: 'alice@example.com',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('business_not_found');
  });
});

describe('RequestBusinessReviewsUseCaseImpl', () => {
  let queue: { add: jest.Mock };
  let securityContext: SecurityContext;
  const useCase = () =>
    new RequestBusinessReviewsUseCaseImpl(
      new BusinessRepositoryTestImpl(),
      queue as never,
      securityContext,
    );

  beforeEach(() => {
    queue = { add: jest.fn().mockResolvedValue(undefined) };
    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };
  });

  it('queues one "Request reviews" job per business', async () => {
    const result = await useCase().execute({ businessId: 'business-1' });

    expect(result.ok).toBe(true);
    expect(queue.add).toHaveBeenCalledWith(
      'review.request.all',
      { businessId: 'business-1', requestedBy: 'user-business-owner-1' },
      { jobId: 'review-request-all-business-1' },
    );
  });

  it('refuses another business', async () => {
    const result = await useCase().execute({ businessId: 'business-2' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('refuses an Enhanced team member', async () => {
    securityContext.role = 'Enhanced';

    const result = await useCase().execute({ businessId: 'business-1' });

    expect(result.ok).toBe(false);
  });

  it('reports a queue failure as infrastructure', async () => {
    queue.add.mockRejectedValue(new Error('redis down'));

    const result = await useCase().execute({ businessId: 'business-1' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('infrastructure');
  });
});
