import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { REVIEW_INPUT_LIMITS } from '@pikslots/shared';
import type {
  FindBusinessReviewsQuery,
  FindPublishedReviewsQuery,
  ReplyToReviewInput,
  RequestReviewLinkInput,
  ReviewStatus,
  SubmitReviewInput,
  UpdateReviewStatusInput,
} from '@pikslots/shared';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PikSlotsEmailValidation } from '../../../shared/decorators/validations/email.validations';

const STATUSES: ReviewStatus[] = ['pending', 'published', 'hidden'];

export class FindBusinessReviewsDto implements FindBusinessReviewsQuery {
  @ApiPropertyOptional({
    enum: STATUSES,
    description: 'Leave out for every status',
  })
  @IsOptional()
  @IsIn(STATUSES)
  status?: ReviewStatus;

  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;

  @ApiPropertyOptional({ example: REVIEW_INPUT_LIMITS.pageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REVIEW_INPUT_LIMITS.maxPageSize)
  limit?: number;
}

export class FindPublishedReviewsDto implements FindPublishedReviewsQuery {
  @ApiPropertyOptional({ description: 'nextCursor from the previous page' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;

  @ApiPropertyOptional({ example: REVIEW_INPUT_LIMITS.pageSize })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REVIEW_INPUT_LIMITS.maxPageSize)
  limit?: number;
}

export class UpdateReviewStatusDto implements UpdateReviewStatusInput {
  @ApiProperty({ enum: ['published', 'hidden'], example: 'published' })
  @IsIn(['published', 'hidden'])
  status: 'published' | 'hidden';
}

export class ReplyToReviewDto implements ReplyToReviewInput {
  @ApiProperty({
    example: 'Thank you, see you next time!',
    description: 'Empty removes the reply.',
  })
  @IsString()
  @MaxLength(REVIEW_INPUT_LIMITS.replyMaxLength)
  reply: string;
}

export class RequestReviewLinkDto implements RequestReviewLinkInput {
  @ApiProperty({ example: 'amina@example.com' })
  @PikSlotsEmailValidation()
  email: string;
}

export class SubmitReviewDto implements SubmitReviewInput {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(REVIEW_INPUT_LIMITS.minRating)
  @Max(REVIEW_INPUT_LIMITS.maxRating)
  rating: number;

  @ApiProperty({
    example: 'Lovely haircut, very friendly.',
    description: 'May be empty.',
  })
  @IsString()
  @MaxLength(REVIEW_INPUT_LIMITS.commentMaxLength)
  comment: string;
}
