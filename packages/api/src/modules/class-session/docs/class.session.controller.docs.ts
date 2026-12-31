import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import { RegisterClassSessionDto } from '../dto/register.class.session.dto';
import { EditClassSessionDto } from '../dto/edit.class.session.dto';

const SESSION_EXAMPLE = {
  id: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7f',
  sessionRef: 'CS3KX9M2P',
  businessId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b',
  classId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7c',
  userId: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7d',
  title: 'Morning Yoga Flow',
  colorCode: '#0d9488',
  cost: 1500,
  durationInMins: 60,
  seats: 10,
  guestCount: 2,
  customerIds: [
    '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a80',
    '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a81',
  ],
  startTime: '2026-12-16T15:00:00.000Z',
  endTime: '2026-12-16T16:00:00.000Z',
  label: 'Confirmed',
  notes: 'Bring a mat',
  videoLink: null,
};

const seatsExceeded = ApiResponse({
  status: HttpStatus.CONFLICT,
  description:
    'More guests than seats. Body has kind "seats_exceeded" and details { guests, seats }; raise seats for this session and retry.',
  schema: {
    example: {
      message: 'This session has 2 seat(s) but 3 guest(s) were added',
      statusCode: 409,
      kind: 'seats_exceeded',
      details: { guests: 3, seats: 2 },
      timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
    },
  },
});

const unauthorized = ApiResponse({
  status: HttpStatus.FORBIDDEN,
  description: 'Caller is not allowed to do this',
  type: PikslotsBaseErrorResponse,
});

const infrastructure = ApiResponse({
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  description: 'Infrastructure failure',
  type: PikslotsBaseErrorResponse,
});

const sessionIdParam = ApiParam({
  name: 'classSessionId',
  description: 'Class session ID',
  example: SESSION_EXAMPLE.id,
});

const businessIdParam = ApiParam({
  name: 'businessId',
  description: 'Business ID',
  example: SESSION_EXAMPLE.businessId,
});

export const RegisterClassSessionDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Create a class session with its guests. Overlaps with other sessions or bookings are allowed.',
    }),
    ApiBody({ type: RegisterClassSessionDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Class session created',
      schema: {
        example: {
          data: {
            message: 'success',
            id: SESSION_EXAMPLE.id,
            sessionRef: SESSION_EXAMPLE.sessionRef,
          },
          statusCode: 201,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Invalid times (not UTC, or end not after start)',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Class, provider or a guest not found in this business',
      type: PikslotsBaseErrorResponse,
    }),
    seatsExceeded,
    unauthorized,
    infrastructure,
  );

export const FindClassSessionsByBusinessDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'List class sessions overlapping a time range. Standard users must pass their own userId.',
    }),
    businessIdParam,
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Class sessions, oldest first',
      schema: {
        example: {
          data: [SESSION_EXAMPLE],
          statusCode: 200,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    unauthorized,
    infrastructure,
  );

export const FindClassSessionsByCustomerDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'List class sessions a customer is a guest on. Standard users only get sessions they run.',
    }),
    businessIdParam,
    ApiParam({
      name: 'customerId',
      description: 'Customer ID',
      example: SESSION_EXAMPLE.customerIds[0],
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Class sessions, oldest first',
      schema: {
        example: {
          data: [SESSION_EXAMPLE],
          statusCode: 200,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    unauthorized,
    infrastructure,
  );

export const FindClassSessionByIdDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get a class session with its guests' }),
    sessionIdParam,
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Class session with guests',
      schema: {
        example: {
          data: {
            ...SESSION_EXAMPLE,
            guests: [
              {
                customerId: SESSION_EXAMPLE.customerIds[0],
                firstName: 'Alice',
                lastName: 'Walker',
                email: 'alice@example.com',
                profileImageUrl: null,
              },
            ],
          },
          statusCode: 200,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Class session not found',
      type: PikslotsBaseErrorResponse,
    }),
    unauthorized,
    infrastructure,
  );

export const EditClassSessionDocs = () =>
  applyDecorators(
    ApiOperation({
      summary:
        'Edit a class session: time, provider, cost, duration, seats, guests, label, notes, video link. The class cannot be changed.',
    }),
    sessionIdParam,
    ApiBody({ type: EditClassSessionDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Class session updated',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Invalid times',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Class session, provider or a guest not found',
      type: PikslotsBaseErrorResponse,
    }),
    seatsExceeded,
    unauthorized,
    infrastructure,
  );

export const DeleteClassSessionDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Delete (soft delete) a class session' }),
    sessionIdParam,
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Class session deleted',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: 'Wed, 16 Dec 2026 15:00:00 GMT',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Class session not found',
      type: PikslotsBaseErrorResponse,
    }),
    unauthorized,
    infrastructure,
  );
