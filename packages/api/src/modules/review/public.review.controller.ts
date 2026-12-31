import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { REVIEW_ENDPOINTS } from '@pikslots/shared';
import type {
  FindPublishedReviewsResponse,
  RequestReviewLinkResponse,
  ReviewLinkResponse,
  SubmitReviewResponse,
} from '@pikslots/shared';
import { EmailRateLimit } from '../../shared/rate-limit/rate.limit.decorators';
import { RateLimitGuard } from '../../shared/rate-limit/rate.limit.guard';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import {
  FindPublishedReviewsDocs,
  FindReviewLinkDocs,
  RequestReviewLinkDocs,
  SubmitReviewDocs,
} from './docs/review.controller.docs';
import {
  FindPublishedReviewsDto,
  RequestReviewLinkDto,
  SubmitReviewDto,
} from './dto/review.dtos';
import { mapReviewError } from './errors/review.errors.map';
import { ReviewUseCasesFactory } from './factory/review.usecases.factory';
import { ReviewResponseMapper } from './mappers/review.response.mapper';

/**
 * The booking page's reviews and the link in a review email. No session: these
 * routes are listed as public in SessionVerifcationMiddleware.
 */
@ApiTags('PublicReviews')
@UseGuards(RateLimitGuard)
@Controller('')
export class PublicReviewController {
  constructor(private readonly reviewUseCasesFactory: ReviewUseCasesFactory) {}

  @FindPublishedReviewsDocs()
  @Get(REVIEW_ENDPOINTS.FIND_PUBLISHED)
  async findPublishedReviews(
    @Res({ passthrough: true }) res: Response,
    @Param('businessSlug') businessSlug: string,
    @Query() query: FindPublishedReviewsDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindPublishedReviewsResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.findPublishedReviewsUseCase.execute({
        businessSlug,
        cursor: query.cursor,
        limit: query.limit,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindPublishedReviewsResponse>(
      {
        reviews: result.value.reviews.map((review) =>
          ReviewResponseMapper.toPublicReviewResponse(review),
        ),
        nextCursor: result.value.nextCursor,
        averageRating: result.value.averageRating,
        count: result.value.count,
      },
      HttpStatus.OK,
    );
  }

  @RequestReviewLinkDocs()
  @EmailRateLimit()
  @Post(REVIEW_ENDPOINTS.REQUEST_LINK)
  async requestReviewLink(
    @Res({ passthrough: true }) res: Response,
    @Param('businessSlug') businessSlug: string,
    @Body() dto: RequestReviewLinkDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<RequestReviewLinkResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.requestReviewLinkUseCase.execute({
        businessSlug,
        email: dto.email,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.ACCEPTED);
    return new PikslotsBaseResponse<RequestReviewLinkResponse>(
      { message: 'success' },
      HttpStatus.ACCEPTED,
    );
  }

  @FindReviewLinkDocs()
  @Get(REVIEW_ENDPOINTS.FIND_LINK)
  async findReviewLink(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ReviewLinkResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.findReviewLinkUseCase.execute({ token });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    const link = result.value;
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ReviewLinkResponse>(
      {
        businessSlug: link.businessSlug,
        businessName: link.businessName,
        serviceTitle: link.serviceTitle,
        bookingStartTime: link.bookingStartTime,
        timeZone: link.timeZone,
        customerFirstName: link.customerFirstName,
        alreadyReviewed: link.alreadyReviewed,
      },
      HttpStatus.OK,
    );
  }

  @SubmitReviewDocs()
  @Post(REVIEW_ENDPOINTS.SUBMIT)
  async submitReview(
    @Res({ passthrough: true }) res: Response,
    @Param('token') token: string,
    @Body() dto: SubmitReviewDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<SubmitReviewResponse>
  > {
    const result = await this.reviewUseCasesFactory.submitReviewUseCase.execute(
      {
        token,
        rating: dto.rating,
        comment: dto.comment,
      },
    );

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse<SubmitReviewResponse>(
      { status: result.value.status },
      HttpStatus.CREATED,
    );
  }
}
