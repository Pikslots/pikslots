import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import { err, IBusinessRepository, ok } from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  BusinessRepository,
  InfrastructureError,
  RequestBusinessReviewsCommand,
  RequestBusinessReviewsUseCase,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { REVIEW_REQUEST_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  REVIEW_REQUEST_JOBS,
  type ReviewRequestAllJobData,
} from '../../../shared/queue/jobs';
import { CANNOT_MANAGE_REVIEWS, canManageReviews } from './review.access';

/**
 * Queues the "Request reviews" job. One runs per business at a time, so a
 * double click doesn't queue the same customers twice (and the per-booking
 * claim would stop a second email anyway).
 */
@Injectable()
export class RequestBusinessReviewsUseCaseImpl implements RequestBusinessReviewsUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @InjectQueue(REVIEW_REQUEST_QUEUE)
    private readonly reviewRequestQueue: Queue<
      ReviewRequestAllJobData,
      void,
      typeof REVIEW_REQUEST_JOBS.REQUEST_ALL
    >,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: RequestBusinessReviewsCommand,
  ): Promise<
    Result<
      void,
      BusinessNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    if (!canManageReviews(this.securityContext, command.businessId))
      return err(CANNOT_MANAGE_REVIEWS());

    const found = await this.businessRepository.findById(command.businessId);
    if (!found.ok) return err(found.error as InfrastructureError);
    if (!found.value)
      return err<BusinessNotFoundError>({
        kind: 'business_not_found',
        by: 'id',
        value: command.businessId,
        message: `Business not found against ${command.businessId}`,
        timestamp: new Date(),
      });

    try {
      await this.reviewRequestQueue.add(
        REVIEW_REQUEST_JOBS.REQUEST_ALL,
        {
          businessId: command.businessId,
          requestedBy: this.securityContext.userId,
        },
        { jobId: `review-request-all-${command.businessId}` },
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to queue review requests',
        timestamp: new Date(),
        cause,
      });
    }

    return ok(undefined);
  }
}
