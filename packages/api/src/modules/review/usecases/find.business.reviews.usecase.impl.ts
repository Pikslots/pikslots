import { Inject, Injectable } from '@nestjs/common';
import { err, IReviewRepository, ok } from '@pikslots/domain';
import type {
  BusinessReviewsResult,
  FindBusinessReviewsCommand,
  FindBusinessReviewsUseCase,
  InfrastructureError,
  Result,
  ReviewRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { REVIEW_INPUT_LIMITS } from '@pikslots/shared';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { canViewBusiness } from '../../business/usecases/business.access';
import { CANNOT_VIEW_REVIEWS, pageLimit } from './review.access';

/** A page of the business's reviews, newest first, with counts for each status. */
@Injectable()
export class FindBusinessReviewsUseCaseImpl implements FindBusinessReviewsUseCase {
  constructor(
    @Inject(IReviewRepository)
    private readonly reviewRepository: ReviewRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: FindBusinessReviewsCommand,
  ): Promise<
    Result<BusinessReviewsResult, UnauthorizedError | InfrastructureError>
  > {
    if (!canViewBusiness(this.securityContext, command.businessId))
      return err(CANNOT_VIEW_REVIEWS());

    const [page, summary] = await Promise.all([
      this.reviewRepository.findPage({
        businessId: command.businessId,
        status: command.status,
        cursor: command.cursor,
        limit: pageLimit(
          command.limit,
          REVIEW_INPUT_LIMITS.pageSize,
          REVIEW_INPUT_LIMITS.maxPageSize,
        ),
      }),
      this.reviewRepository.summarize(command.businessId),
    ]);
    if (!page.ok) return err(page.error);
    if (!summary.ok) return err(summary.error);

    return ok({ ...page.value, summary: summary.value });
  }
}
