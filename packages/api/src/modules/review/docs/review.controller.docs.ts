import { HttpStatus, applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import {
  ReplyToReviewDto,
  RequestReviewLinkDto,
  SubmitReviewDto,
  UpdateReviewStatusDto,
} from '../dto/review.dtos';

const REVIEW_EXAMPLE = {
  id: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b',
  bookingId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c',
  customerId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
  customerName: 'Amina Khan',
  serviceTitle: 'Haircut',
  bookingStartTime: '2026-06-16T15:00:00.000Z',
  rating: 5,
  comment: 'Lovely haircut, very friendly.',
  status: 'published',
  publishedAt: '2026-06-16T17:10:00.000Z',
  reply: 'Thank you, see you next time!',
  repliedAt: '2026-06-17T09:00:00.000Z',
  createdAt: '2026-06-16T17:10:00.000Z',
};

const PUBLIC_REVIEW_EXAMPLE = {
  id: REVIEW_EXAMPLE.id,
  customerName: 'Amina K.',
  serviceTitle: 'Haircut',
  rating: 5,
  comment: REVIEW_EXAMPLE.comment,
  reply: REVIEW_EXAMPLE.reply,
  repliedAt: REVIEW_EXAMPLE.repliedAt,
  createdAt: REVIEW_EXAMPLE.createdAt,
};

const ok = (description: string, data: unknown, status = HttpStatus.OK) =>
  ApiResponse({
    status,
    description,
    schema: {
      example: {
        data,
        statusCode: status,
        timestamp: '2026-01-01T00:00:00.000Z',
      },
    },
  });

const fails = (status: HttpStatus, description: string) =>
  ApiResponse({ status, description, type: PikslotsBaseErrorResponse });

const SERVER_ERROR = fails(
  HttpStatus.INTERNAL_SERVER_ERROR,
  'Database or infrastructure failure',
);

const CURSOR_QUERIES = [
  ApiQuery({
    name: 'cursor',
    required: false,
    description: 'nextCursor from the previous page',
  }),
  ApiQuery({ name: 'limit', required: false, example: 20 }),
];

export const FindBusinessReviewsDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: "List a business's reviews, newest first",
      description:
        'Any team member of the business can read them. The summary counts every status and averages published reviews.',
    }),
    ApiParam({ name: 'id', description: 'Business ID' }),
    ApiQuery({
      name: 'status',
      required: false,
      enum: ['pending', 'published', 'hidden'],
    }),
    ...CURSOR_QUERIES,
    ok('Reviews retrieved', {
      reviews: [REVIEW_EXAMPLE],
      nextCursor: null,
      summary: {
        averageRating: 4.8,
        publishedCount: 12,
        pendingCount: 2,
        hiddenCount: 1,
        totalCount: 15,
      },
    }),
    fails(HttpStatus.UNAUTHORIZED, 'Not a member of this business'),
    SERVER_ERROR,
  );

export const RequestBusinessReviewsDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Email a review request to recent customers',
      description:
        'Starts a background job for bookings that ended in the last 30 days, are not labelled Cancelled or No Show, and were not asked yet. The caller is notified when every request is queued.',
    }),
    ApiParam({ name: 'id', description: 'Business ID' }),
    ok('Requests queued', { message: 'queued' }, HttpStatus.ACCEPTED),
    fails(HttpStatus.UNAUTHORIZED, 'Not allowed to manage reviews'),
    fails(HttpStatus.NOT_FOUND, 'Business not found'),
    SERVER_ERROR,
  );

export const UpdateReviewStatusDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Publish a review or hide it' }),
    ApiParam({ name: 'reviewId', description: 'Review ID' }),
    ApiBody({ type: UpdateReviewStatusDto }),
    ok('Review updated', REVIEW_EXAMPLE),
    fails(HttpStatus.UNAUTHORIZED, 'Not allowed to manage reviews'),
    fails(HttpStatus.NOT_FOUND, 'Review not found'),
    SERVER_ERROR,
  );

export const ReplyToReviewDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Set the public reply to a review',
      description: 'An empty reply removes it.',
    }),
    ApiParam({ name: 'reviewId', description: 'Review ID' }),
    ApiBody({ type: ReplyToReviewDto }),
    ok('Reply saved', REVIEW_EXAMPLE),
    fails(HttpStatus.BAD_REQUEST, 'Reply is too long'),
    fails(HttpStatus.UNAUTHORIZED, 'Not allowed to manage reviews'),
    fails(HttpStatus.NOT_FOUND, 'Review not found'),
    SERVER_ERROR,
  );

export const FindPublishedReviewsDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: "A booking page's published reviews, newest first",
      description:
        'Public. Names are shortened to first name and last initial.',
    }),
    ApiParam({ name: 'businessSlug', example: 'joes-barbershop' }),
    ...CURSOR_QUERIES,
    ok('Reviews retrieved', {
      reviews: [PUBLIC_REVIEW_EXAMPLE],
      nextCursor: null,
      averageRating: 4.8,
      count: 12,
    }),
    fails(HttpStatus.NOT_FOUND, 'Business not found'),
    SERVER_ERROR,
  );

export const RequestReviewLinkDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Email a review link to a customer',
      description:
        'Public. Sends a link for the latest booking labelled Completed of the customer with this email. Answers the same whether or not one was found.',
    }),
    ApiParam({ name: 'businessSlug', example: 'joes-barbershop' }),
    ApiBody({ type: RequestReviewLinkDto }),
    ok('Accepted', { message: 'success' }, HttpStatus.ACCEPTED),
    fails(HttpStatus.BAD_REQUEST, 'Not an email address'),
    fails(HttpStatus.NOT_FOUND, 'Business not found'),
    SERVER_ERROR,
  );

export const FindReviewLinkDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'What a review link is for',
      description: 'Public. The token comes from the review request email.',
    }),
    ApiParam({ name: 'token', description: 'Token from the review email' }),
    ok('Link details', {
      businessSlug: 'joes-barbershop',
      businessName: "Joe's Barbershop",
      serviceTitle: 'Haircut',
      bookingStartTime: '2026-06-16T15:00:00.000Z',
      timeZone: 'Europe/London',
      customerFirstName: 'Amina',
      alreadyReviewed: false,
    }),
    fails(
      HttpStatus.GONE,
      'The link expired or is invalid, or the booking can no longer be reviewed',
    ),
    SERVER_ERROR,
  );

export const SubmitReviewDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Submit a review from a review link',
      description:
        'Public. Published straight away when the business auto-publishes reviews, pending otherwise.',
    }),
    ApiParam({ name: 'token', description: 'Token from the review email' }),
    ApiBody({ type: SubmitReviewDto }),
    ok('Review saved', { status: 'pending' }, HttpStatus.CREATED),
    fails(HttpStatus.BAD_REQUEST, 'Rating or comment is not valid'),
    fails(HttpStatus.CONFLICT, 'The booking was already reviewed'),
    fails(
      HttpStatus.GONE,
      'The link expired or is invalid, or the booking can no longer be reviewed',
    ),
    SERVER_ERROR,
  );
