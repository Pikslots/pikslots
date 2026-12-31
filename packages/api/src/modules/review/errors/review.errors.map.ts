import { HttpStatus } from '@nestjs/common';
import type {
  BookingNotReviewableError,
  BusinessNotFoundError,
  InfrastructureError,
  ReviewAlreadySubmittedError,
  ReviewLinkInvalidError,
  ReviewNotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';

type ReviewError =
  | ReviewNotFoundError
  | ReviewLinkInvalidError
  | ReviewAlreadySubmittedError
  | BookingNotReviewableError
  | BusinessNotFoundError
  | UnauthorizedError
  | ValidationError
  | InfrastructureError;

const reviewErrorMap: Record<
  ReviewError['kind'],
  (error: ReviewError) => PikslotsBaseErrorResponse
> = {
  review_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  business_not_found: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.NOT_FOUND),
  // 410: the link existed but can't be used any more; the form says why
  review_link_invalid: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.GONE),
  booking_not_reviewable: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.GONE),
  review_already_submitted: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.CONFLICT),
  validation: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.BAD_REQUEST),
  unauthorized: (error) =>
    new PikslotsBaseErrorResponse(error.message, HttpStatus.FORBIDDEN),
  infrastructure: () =>
    new PikslotsBaseErrorResponse(
      'Something went wrong. Please try again later.',
      HttpStatus.INTERNAL_SERVER_ERROR,
    ),
};

export function mapReviewError(error: ReviewError): PikslotsBaseErrorResponse {
  return reviewErrorMap[error.kind](error);
}
