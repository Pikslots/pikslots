import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IBookingRepository,
  IBusinessRepository,
  ICustomerRepository,
  IReviewRepository,
  IReviewRequestRepository,
  REVIEW_LIMITS,
} from '@pikslots/domain';
import type {
  BookingRepository,
  BusinessRepository,
  CustomerRepository,
  ReviewRepository,
  ReviewRequestRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import type { Env } from '../../../shared/config/env';
import {
  emailFormatOf,
  formatEmailDate,
} from '../../../shared/email/email.format';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';
import { REVIEW_REQUEST_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  REVIEW_REQUEST_JOBS,
  reviewRequestJobId,
  type ReviewRequestAllJobData,
  type ReviewRequestJob,
  type ReviewRequestSendJobData,
} from '../../../shared/queue/jobs';
import { ReviewTokenService } from '../token/review.token.service';
import { buildReviewPageUrl } from '../token/review.link';

/** "Request reviews" asks customers whose booking ended in this many days. */
export const REQUEST_ALL_WINDOW_DAYS = 30;
const BATCH_SIZE = 500;
const DAY_MS = 24 * 60 * 60_000;
export const CUSTOMER_RESEND_WAIT_MS = 10 * 60_000; // a customer asking again sooner than this after an email gets no second one

/**
 * Sends review request emails, and runs "Request reviews".
 *
 * SEND claims the booking before emailing, so the customer is asked once
 * whichever sender gets there first. If the email fails the claim is undone
 * and BullMQ retries the job.
 */
@Processor(REVIEW_REQUEST_QUEUE)
export class ReviewRequestProcessor extends WorkerHost {
  private readonly logger = new Logger(ReviewRequestProcessor.name);

  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IReviewRepository)
    private readonly reviewRepository: ReviewRepository,
    @Inject(IReviewRequestRepository)
    private readonly reviewRequestRepository: ReviewRequestRepository,
    @InjectQueue(REVIEW_REQUEST_QUEUE)
    private readonly reviewRequestQueue: Queue<
      ReviewRequestSendJobData,
      void,
      typeof REVIEW_REQUEST_JOBS.SEND
    >,
    private readonly tokens: ReviewTokenService,
    private readonly emailService: PikslotEmailService,
    private readonly notificationDispatchService: NotificationDispatchService,
    private readonly configService: ConfigService<Env, true>,
  ) {
    super();
  }

  async process(job: ReviewRequestJob): Promise<void> {
    if (job.name === REVIEW_REQUEST_JOBS.REQUEST_ALL)
      return this.requestAll(job.data);
    return this.send(job.data);
  }

  // ── SEND ────────────────────────────────────────────────────────────────────

  async send(data: ReviewRequestSendJobData): Promise<void> {
    const bookingResult = await this.bookingRepository.findById(data.bookingId);
    if (!bookingResult.ok) throw new Error(JSON.stringify(bookingResult.error));
    const booking = bookingResult.value;
    if (!booking || !booking.isReviewable()) return;

    const reviewed = await this.reviewRepository.existsForBooking(booking.id);
    if (!reviewed.ok) throw new Error(JSON.stringify(reviewed.error));
    if (reviewed.value) return;

    const businessResult = await this.businessRepository.findById(
      booking.businessId,
    );
    if (!businessResult.ok)
      throw new Error(JSON.stringify(businessResult.error));
    const business = businessResult.value;
    if (!business) return;
    // the business may have turned review emails off since it was queued
    if (data.source === 'schedule' && !business.reviewSettings.sendReviewEmails)
      return;

    const customerResult = await this.customerRepository.findById(
      booking.customerId,
    );
    const customer =
      customerResult.ok &&
      customerResult.value &&
      !customerResult.value.isDeleted
        ? customerResult.value
        : null;
    const email = customer?.email?.trim();

    // A customer asking for the link is sent it again, unless one just went out; anyone else claims it first.
    const claimed = await this.claim(booking.id, data.source);
    if (!claimed) return;

    // nobody to write to: leave it claimed so the scheduler stops picking it up
    if (!customer || !email) return;

    const token = this.tokens.sign({
      bookingId: booking.id,
      businessId: business.id,
    });
    const frontendUrl = this.configService.get('FRONTEND_PUBLIC_URL', {
      infer: true,
    });
    const reviewUrl = buildReviewPageUrl(frontendUrl, business.slug, token);
    const ratingUrls = Array.from(
      { length: REVIEW_LIMITS.maxRating },
      (_, i) => `${reviewUrl}&rating=${i + 1}`,
    );

    const sent = await this.emailService.sendEmail({
      to: email,
      subject: `How was your visit to ${business.name}?`,
      template: 'review-request',
      fromName:
        business.notificationCustomization.emailSenderName || business.name,
      context: {
        firstName: customer.name.firstName,
        businessName: business.name,
        serviceName: booking.serviceSnapshot.title,
        bookingDate: formatEmailDate(
          booking.bookingStartTime,
          emailFormatOf(business, 'customer'),
        ),
        reviewUrl,
        ratingUrls,
        signature: business.notificationCustomization.emailSignature,
      },
    });

    if (!sent.ok) {
      if (data.source !== 'customer')
        await this.reviewRequestRepository.release(booking.id);
      throw new Error(sent.error.message);
    }
  }

  private async claim(
    bookingId: string,
    source: ReviewRequestSendJobData['source'],
  ): Promise<boolean> {
    if (source === 'customer') {
      const again = await this.reviewRequestRepository.claimAgain(
        bookingId,
        new Date(Date.now() - CUSTOMER_RESEND_WAIT_MS),
      );
      if (!again.ok) throw new Error(JSON.stringify(again.error));
      return again.value;
    }
    const claimed = await this.reviewRequestRepository.claim(bookingId);
    if (!claimed.ok) throw new Error(JSON.stringify(claimed.error));
    return claimed.value;
  }

  // ── REQUEST_ALL ─────────────────────────────────────────────────────────────

  /**
   * Queues a SEND for each reviewable booking of the business that ended in the
   * last 30 days and hasn't been asked, in batches so a large business never
   * sits in memory at once. Then tells the person who asked how many went out.
   */
  async requestAll(data: ReviewRequestAllJobData): Promise<void> {
    const now = new Date();
    const window = {
      endedAfter: new Date(now.getTime() - REQUEST_ALL_WINDOW_DAYS * DAY_MS),
      endedBefore: now,
      limit: BATCH_SIZE,
    };

    let queued = 0;
    let afterBookingId: string | null = null;
    for (;;) {
      const batch =
        await this.reviewRequestRepository.findRequestableForBusiness(
          data.businessId,
          { ...window, afterBookingId },
        );
      if (!batch.ok) throw new Error(JSON.stringify(batch.error));
      if (batch.value.length === 0) break;

      await this.reviewRequestQueue.addBulk(
        batch.value.map((candidate) => ({
          name: REVIEW_REQUEST_JOBS.SEND,
          data: { bookingId: candidate.bookingId, source: 'business' },
          opts: { jobId: reviewRequestJobId(candidate.bookingId) },
        })),
      );
      queued += batch.value.length;
      afterBookingId = batch.value[batch.value.length - 1].bookingId;
      if (batch.value.length < BATCH_SIZE) break;
    }

    this.logger.log(
      `Queued ${queued} review requests for business ${data.businessId}`,
    );

    await this.notificationDispatchService.dispatch({
      userId: data.requestedBy,
      businessId: data.businessId,
      kind: 'booking',
      iconClassName: NOTIFICATION_ICON_CLASS_NAMES.booking,
      title: queued > 0 ? 'Review requests sent' : 'No one to ask for a review',
      message:
        queued > 0
          ? `Asking ${queued} customer${queued === 1 ? '' : 's'} for a review.`
          : `No bookings from the last ${REQUEST_ALL_WINDOW_DAYS} days are waiting for a review request.`,
      href: '/home/settings/reviews',
    });
  }
}
