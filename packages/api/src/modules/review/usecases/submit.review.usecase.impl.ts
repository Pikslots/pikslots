import { Inject, Injectable, Logger } from '@nestjs/common';
import { err, IReviewRepository, ok, Review } from '@pikslots/domain';
import type {
  ReviewAlreadySubmittedError,
  Result,
  ReviewRepository,
  SubmitReviewCommand,
  SubmitReviewUseCase,
  ValidationError,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';
import { ReviewLinkLoader, type ReviewLinkError } from './review.link.loader';

const ALREADY_SUBMITTED = (bookingId: string): ReviewAlreadySubmittedError => ({
  kind: 'review_already_submitted',
  bookingId,
  message: 'This booking has already been reviewed',
  timestamp: new Date(),
});

/**
 * Saves the customer's review from the link in their email. The review is
 * published straight away when the business auto-publishes, and waits for the
 * business otherwise. Either way the team is notified.
 */
@Injectable()
export class SubmitReviewUseCaseImpl implements SubmitReviewUseCase {
  private readonly logger = new Logger(SubmitReviewUseCaseImpl.name);

  constructor(
    private readonly linkLoader: ReviewLinkLoader,
    @Inject(IReviewRepository)
    private readonly reviewRepository: ReviewRepository,
    private readonly notificationDispatchService: NotificationDispatchService,
  ) {}

  async execute(
    command: SubmitReviewCommand,
  ): Promise<
    Result<
      Review,
      ReviewLinkError | ReviewAlreadySubmittedError | ValidationError
    >
  > {
    const loaded = await this.linkLoader.load(command.token);
    if (!loaded.ok) return err(loaded.error);
    const { booking, business, customer } = loaded.value;

    const reviewed = await this.reviewRepository.existsForBooking(booking.id);
    if (!reviewed.ok) return err(reviewed.error);
    if (reviewed.value) return err(ALREADY_SUBMITTED(booking.id));

    const created = Review.create({
      id: uuidv7(),
      businessId: business.id,
      bookingId: booking.id,
      customerId: booking.customerId,
      customerName: customer
        ? `${customer.name.firstName} ${customer.name.lastName}`
        : '',
      serviceTitle: booking.serviceSnapshot.title,
      bookingStartTime: booking.bookingStartTime,
      rating: command.rating,
      comment: command.comment,
      autoPublish: business.reviewSettings.autoPublish,
    });
    if (!created.ok) return err(created.error);
    const review = created.value;

    // the unique booking_id also catches two submits racing each other
    const saved = await this.reviewRepository.save(review);
    if (!saved.ok) return err(saved.error);

    await this.notifyTeam(review).catch((cause: unknown) =>
      this.logger.warn(`Failed to notify about a new review: ${String(cause)}`),
    );

    return ok(review);
  }

  private notifyTeam(review: Review): Promise<void> {
    const who = Review.publicName(review.customerName) || 'A customer';
    const stars = `${review.rating} star${review.rating === 1 ? '' : 's'}`;
    return this.notificationDispatchService.dispatch({
      businessId: review.businessId,
      kind: 'booking',
      iconClassName: NOTIFICATION_ICON_CLASS_NAMES.booking,
      title: 'New review',
      message: `${who} left ${stars} for ${review.serviceTitle}.`,
      body: [
        review.comment || 'No comment.',
        review.isPublished
          ? 'It is on your booking page.'
          : 'Publish it from Settings → Reviews to show it on your booking page.',
      ],
      href: '/home/settings/reviews',
    });
  }
}
