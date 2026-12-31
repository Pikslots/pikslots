import { Inject, Injectable } from '@nestjs/common';
import { err, IReviewRepository, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  Result,
  Review,
  ReviewNotFoundError,
  ReviewRepository,
  UnauthorizedError,
  UpdateReviewStatusCommand,
  UpdateReviewStatusUseCase,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  CANNOT_MANAGE_REVIEWS,
  canManageReviews,
  REVIEW_NOT_FOUND,
} from './review.access';

/** Publishes a review on the booking page, or hides it from there. */
@Injectable()
export class UpdateReviewStatusUseCaseImpl implements UpdateReviewStatusUseCase {
  constructor(
    @Inject(IReviewRepository)
    private readonly reviewRepository: ReviewRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateReviewStatusCommand,
  ): Promise<
    Result<
      Review,
      ReviewNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const found = await this.reviewRepository.findById(command.id);
    if (!found.ok) return err(found.error);
    const review = found.value;
    if (!review) return err(REVIEW_NOT_FOUND(command.id));

    if (!canManageReviews(this.securityContext, review.businessId))
      return err(CANNOT_MANAGE_REVIEWS());

    const { userId } = this.securityContext;
    const updated =
      command.status === 'published'
        ? review.publish(userId)
        : review.hide(userId);
    if (updated === review) return ok(review);

    const saved = await this.reviewRepository.update(updated);
    if (!saved.ok) return err(saved.error);

    return ok(updated);
  }
}
