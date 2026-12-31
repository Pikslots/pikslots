import { Inject, Injectable } from '@nestjs/common';
import { err, IReviewRepository, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  ReplyToReviewCommand,
  ReplyToReviewUseCase,
  Result,
  Review,
  ReviewNotFoundError,
  ReviewRepository,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  CANNOT_MANAGE_REVIEWS,
  canManageReviews,
  REVIEW_NOT_FOUND,
} from './review.access';

/** Sets the business's public reply to a review. An empty reply removes it. */
@Injectable()
export class ReplyToReviewUseCaseImpl implements ReplyToReviewUseCase {
  constructor(
    @Inject(IReviewRepository)
    private readonly reviewRepository: ReviewRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: ReplyToReviewCommand,
  ): Promise<
    Result<
      Review,
      | ReviewNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const found = await this.reviewRepository.findById(command.id);
    if (!found.ok) return err(found.error);
    const review = found.value;
    if (!review) return err(REVIEW_NOT_FOUND(command.id));

    if (!canManageReviews(this.securityContext, review.businessId))
      return err(CANNOT_MANAGE_REVIEWS());

    const replied = review.reply(command.reply, this.securityContext.userId);
    if (!replied.ok) return err(replied.error);
    if (replied.value === review) return ok(review);

    const saved = await this.reviewRepository.update(replied.value);
    if (!saved.ok) return err(saved.error);

    return ok(replied.value);
  }
}
