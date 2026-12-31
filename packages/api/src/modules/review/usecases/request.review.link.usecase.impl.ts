import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IBusinessRepository,
  IReviewRequestRepository,
  ok,
} from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  BusinessRepository,
  InfrastructureError,
  RequestReviewLinkCommand,
  RequestReviewLinkUseCase,
  Result,
  ReviewRequestRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { REVIEW_REQUEST_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  REVIEW_REQUEST_JOBS,
  type ReviewRequestSendJobData,
} from '../../../shared/queue/jobs';

/**
 * "Write a review" on the booking page: emails a review link for the
 * customer's latest Completed booking without a review. The result is the
 * same whether or not one was found.
 */
@Injectable()
export class RequestReviewLinkUseCaseImpl implements RequestReviewLinkUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IReviewRequestRepository)
    private readonly reviewRequestRepository: ReviewRequestRepository,
    @InjectQueue(REVIEW_REQUEST_QUEUE)
    private readonly reviewRequestQueue: Queue<
      ReviewRequestSendJobData,
      void,
      typeof REVIEW_REQUEST_JOBS.SEND
    >,
  ) {}

  async execute(
    command: RequestReviewLinkCommand,
  ): Promise<Result<void, BusinessNotFoundError | InfrastructureError>> {
    const found = await this.businessRepository.findBySlug(
      command.businessSlug,
    );
    if (!found.ok) return err(found.error as InfrastructureError);
    const business = found.value;
    if (!business)
      return err<BusinessNotFoundError>({
        kind: 'business_not_found',
        by: 'slug',
        value: command.businessSlug,
        message: `Business not found against ${command.businessSlug}`,
        timestamp: new Date(),
      });

    const candidate =
      await this.reviewRequestRepository.findLatestReviewableForEmail(
        business.id,
        command.email,
        new Date(),
      );
    if (!candidate.ok) return err(candidate.error);
    if (!candidate.value) return ok(undefined);

    try {
      // No fixed job id: the customer asked, so this email goes out even when
      // a scheduled one for the same booking is still waiting.
      await this.reviewRequestQueue.add(REVIEW_REQUEST_JOBS.SEND, {
        bookingId: candidate.value.bookingId,
        source: 'customer',
      });
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to queue a review link',
        timestamp: new Date(),
        cause,
      });
    }

    return ok(undefined);
  }
}
