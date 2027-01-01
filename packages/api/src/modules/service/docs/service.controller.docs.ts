import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiResponse } from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import { RegisterServiceDto } from '../dto/register.service.dto';
import { EditServiceDto } from '../dto/edit.service.dto';
import { UpdateServiceAvatarDto } from '../dto/update.service.avatar.dto';

export const RegisterServiceDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Register a new service for the authenticated business',
    }),
    ApiBody({ type: RegisterServiceDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Service registered successfully',
      schema: {
        example: {
          data: { id: 'svc_01j...', title: 'Haircut' },
          statusCode: 201,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'A service with this title already exists for this business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const DeleteServiceDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Delete a service by ID' }),
    ApiParam({
      name: 'serviceId',
      description: 'Service ID',
      example: 'svc_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Service deleted successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Service not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description:
        "The service has bookings that haven't ended and aren't cancelled or no-show. Cancel or move them first. Past bookings don't block deleting.",
      schema: {
        example: {
          message:
            'This service has 2 upcoming bookings. Cancel or move them, then try again.',
          statusCode: 409,
          timestamp: 'Fri, 01 Jan 2027 00:00:00 GMT',
          kind: 'has_upcoming_bookings',
          upcomingBookings: 2,
          upcomingClassSessions: 0,
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const EditServiceDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update an existing service' }),
    ApiParam({
      name: 'serviceId',
      description: 'Service ID',
      example: 'svc_01j...',
    }),
    ApiBody({ type: EditServiceDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Service updated successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Service not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to edit this service',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const FindAllServicesByBusinessDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get all services for a business' }),
    ApiParam({
      name: 'businessId',
      description: 'Business ID',
      example: 'biz_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Services retrieved successfully',
      schema: {
        example: {
          data: [
            {
              id: 'svc_01j...',
              title: 'Haircut',
              description: '30-min haircut',
              images: [],
              durationInMins: 30,
              bufferTimeInMins: 5,
              cost: 25,
              isHiddenFromBookingPage: false,
              businessId: 'biz_01j...',
              colorCode: '#F54927',
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        "The business is not the caller's own (a Platform Owner may read any business)",
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateServiceAvatarDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update avatar image key for a service' }),
    ApiParam({
      name: 'serviceId',
      description: 'Target service ID',
      example: 'usr_01j...',
    }),
    ApiBody({ type: UpdateServiceAvatarDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Avatar updated successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'service not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );
