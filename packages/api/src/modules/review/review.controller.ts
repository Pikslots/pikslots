import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { REVIEW_ENDPOINTS } from '@pikslots/shared';
import type {
  FindBusinessReviewsResponse,
  ReplyToReviewResponse,
  RequestBusinessReviewsResponse,
  UpdateReviewStatusResponse,
} from '@pikslots/shared';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import {
  FindBusinessReviewsDocs,
  ReplyToReviewDocs,
  RequestBusinessReviewsDocs,
  UpdateReviewStatusDocs,
} from './docs/review.controller.docs';
import {
  FindBusinessReviewsDto,
  ReplyToReviewDto,
  UpdateReviewStatusDto,
} from './dto/review.dtos';
import { mapReviewError } from './errors/review.errors.map';
import { ReviewUseCasesFactory } from './factory/review.usecases.factory';
import { ReviewResponseMapper } from './mappers/review.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

/** Settings → Reviews. */
@ApiTags('Reviews')
@Controller('')
@UseInterceptors(AuditLogInterceptor)
export class ReviewController {
  constructor(private readonly reviewUseCasesFactory: ReviewUseCasesFactory) {}

  @FindBusinessReviewsDocs()
  @Get(REVIEW_ENDPOINTS.FIND_BY_BUSINESS)
  async findBusinessReviews(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Query() query: FindBusinessReviewsDto,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<FindBusinessReviewsResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.findBusinessReviewsUseCase.execute({
        businessId,
        status: query.status,
        cursor: query.cursor,
        limit: query.limit,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<FindBusinessReviewsResponse>(
      {
        reviews: result.value.reviews.map((review) =>
          ReviewResponseMapper.toReviewResponse(review),
        ),
        nextCursor: result.value.nextCursor,
        summary: ReviewResponseMapper.toSummaryResponse(result.value.summary),
      },
      HttpStatus.OK,
    );
  }

  @RequestBusinessReviewsDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.REVIEWS_REQUESTED,
    description: 'Requested reviews from recent customers',
  })
  @Post(REVIEW_ENDPOINTS.REQUEST)
  async requestBusinessReviews(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<RequestBusinessReviewsResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.requestBusinessReviewsUseCase.execute({
        businessId,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.ACCEPTED);
    return new PikslotsBaseResponse<RequestBusinessReviewsResponse>(
      { message: 'queued' },
      HttpStatus.ACCEPTED,
    );
  }

  @UpdateReviewStatusDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog<UpdateReviewStatusDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.REVIEW_STATUS_UPDATED,
    description: ({ body }) =>
      body.status === 'published' ? 'Published a review' : 'Hid a review',
    entityType: 'review',
    entityId: ({ params }) => params.reviewId,
  })
  @Patch(REVIEW_ENDPOINTS.UPDATE_STATUS)
  async updateReviewStatus(
    @Res({ passthrough: true }) res: Response,
    @Param('reviewId', UuidParamPipe) reviewId: string,
    @Body() dto: UpdateReviewStatusDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<UpdateReviewStatusResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.updateReviewStatusUseCase.execute({
        id: reviewId,
        status: dto.status,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<UpdateReviewStatusResponse>(
      ReviewResponseMapper.toReviewResponse(result.value),
      HttpStatus.OK,
    );
  }

  @ReplyToReviewDocs()
  @UseGuards(RolesGuard)
  @Roles('Platform Owner', 'Business Owner', 'Admin')
  @AuditLog<ReplyToReviewDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.REVIEW_REPLIED,
    description: ({ body }) =>
      body.reply.trim() ? 'Replied to a review' : 'Removed a review reply',
    entityType: 'review',
    entityId: ({ params }) => params.reviewId,
  })
  @Put(REVIEW_ENDPOINTS.REPLY)
  async replyToReview(
    @Res({ passthrough: true }) res: Response,
    @Param('reviewId', UuidParamPipe) reviewId: string,
    @Body() dto: ReplyToReviewDto,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<ReplyToReviewResponse>
  > {
    const result =
      await this.reviewUseCasesFactory.replyToReviewUseCase.execute({
        id: reviewId,
        reply: dto.reply,
      });

    if (!result.ok) {
      const errorResponse = mapReviewError(result.error);
      res.status(errorResponse.statusCode);
      return errorResponse;
    }

    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse<ReplyToReviewResponse>(
      ReviewResponseMapper.toReviewResponse(result.value),
      HttpStatus.OK,
    );
  }
}
