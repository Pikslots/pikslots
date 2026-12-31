import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IReviewRequestRepository } from '@pikslots/domain';
import type { ReviewRequestRepository } from '@pikslots/domain';
import { Queue } from 'bullmq';
import { REVIEW_REQUEST_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  REVIEW_REQUEST_JOBS,
  reviewRequestJobId,
  type ReviewRequestSendJobData,
} from '../../../shared/queue/jobs';

/**
 * A booking whose send time passed longer ago than this isn't emailed on its
 * own. A booking found a few days late still gets its email, but
 * turning review emails on doesn't email every past customer ("Request
 * reviews" does).
 */
export const REVIEW_EMAIL_MAX_LATE_DAYS = 7;
const BATCH_SIZE = 500;

/**
 * Every 5 minutes, queues a review email for each ended booking (not Cancelled or No Show)
 * at businesses with review emails on, once the business's chosen wait after
 * the booking (Settings → Reviews, 1 hour by default) has passed. A
 * booking already in the queue isn't added twice, and the worker's claim stops
 * a second email.
 */
@Injectable()
export class ReviewRequestScheduler {
  private readonly logger = new Logger(ReviewRequestScheduler.name);

  constructor(
    @Inject(IReviewRequestRepository)
    private readonly reviewRequestRepository: ReviewRequestRepository,
    @InjectQueue(REVIEW_REQUEST_QUEUE)
    private readonly reviewRequestQueue: Queue<
      ReviewRequestSendJobData,
      void,
      typeof REVIEW_REQUEST_JOBS.SEND
    >,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scanForDueReviewRequests(): Promise<void> {
    await this.queueDueReviewRequests(new Date());
  }

  /** Queues the requests due at `now`; returns how many were queued. */
  async queueDueReviewRequests(now: Date): Promise<number> {
    const window = {
      now,
      maxLateDays: REVIEW_EMAIL_MAX_LATE_DAYS,
      limit: BATCH_SIZE,
    };

    let queued = 0;
    let afterBookingId: string | null = null;
    try {
      for (;;) {
        const batch = await this.reviewRequestRepository.findDue({
          ...window,
          afterBookingId,
        });
        if (!batch.ok) {
          this.logger.warn(
            `Failed to scan for review requests: ${JSON.stringify(batch.error)}`,
          );
          break;
        }
        if (batch.value.length === 0) break;

        await this.reviewRequestQueue.addBulk(
          batch.value.map((candidate) => ({
            name: REVIEW_REQUEST_JOBS.SEND,
            data: { bookingId: candidate.bookingId, source: 'schedule' },
            opts: { jobId: reviewRequestJobId(candidate.bookingId) },
          })),
        );
        queued += batch.value.length;
        afterBookingId = batch.value[batch.value.length - 1].bookingId;
        if (batch.value.length < BATCH_SIZE) break;
      }
    } catch (cause) {
      this.logger.warn(`Failed to queue review requests: ${String(cause)}`);
    }

    return queued;
  }
}
