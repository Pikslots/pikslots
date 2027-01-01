import { HttpStatus, applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
} from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from '../../../shared/types/base.error.response';
import { RegisterCustomerDto } from '../dto/register.customer.dto';
import { EditCustomerDto } from '../dto/edit.customer.dto';
import { UpdateCustomerProfileImageDto } from '../dto/update.customer.profile.image.dto';
import { DebounceCustomerSearchDto } from '../dto/debounce.customer.search.dto';
import { CreateCustomerImportDto } from '../dto/create.customer.import.dto';

export const RegisterCustomerDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Register a new customer for a business' }),
    ApiBody({ type: RegisterCustomerDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Customer registered successfully',
      schema: {
        example: {
          data: { message: 'success' },
          statusCode: 201,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description:
        'A customer with this email already exists for this business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to register a customer',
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

export const EditCustomerDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Edit an existing customer' }),
    ApiParam({
      name: 'customerId',
      description: 'Customer ID',
      example: 'cus_01j...',
    }),
    ApiBody({ type: EditCustomerDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customer updated successfully',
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
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to edit this customer',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const DeleteCustomerDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Delete a customer by ID' }),
    ApiParam({
      name: 'customerId',
      description: 'Customer ID',
      example: 'cus_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customer deleted successfully',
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
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description:
        "The customer has bookings or class seats that haven't ended, leaving out cancelled and no-show bookings. Cancel or move them first.",
      schema: {
        example: {
          message:
            'This customer has 2 upcoming bookings and 1 upcoming class session. Cancel or move them, then try again.',
          statusCode: 409,
          timestamp: 'Fri, 01 Jan 2027 00:00:00 GMT',
          kind: 'has_upcoming_bookings',
          upcomingBookings: 2,
          upcomingClassSessions: 1,
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to delete this customer',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const FindCustomerByIdDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get a customer by ID' }),
    ApiParam({
      name: 'customerId',
      description: 'Customer ID',
      example: 'cus_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customer retrieved successfully',
      schema: {
        example: {
          data: {
            id: 'cus_01j...',
            firstName: 'John',
            lastName: 'Doe',
            profileImageUrl: null,
            email: 'john@example.com',
            additionalEmail: null,
            primaryPhone: '+15551234567',
            additionalPhone: null,
            company: 'Acme Corp',
            country: 'United States',
            address: '123 Main St',
            city: 'New York',
            state: 'NY',
            zipCode: '10001',
            notes: null,
            customerSocialLinks: {},
            businessId: 'biz_01j...',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to view this customer',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const FindAllCustomersByBusinessDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Get all customers for a business' }),
    ApiParam({
      name: 'businessId',
      description: 'Business ID',
      example: 'biz_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customers retrieved successfully',
      schema: {
        example: {
          data: [
            {
              id: 'cus_01j...',
              firstName: 'John',
              lastName: 'Doe',
              profileImageUrl: null,
              email: 'john@example.com',
              additionalEmail: null,
              primaryPhone: '+15551234567',
              additionalPhone: null,
              company: 'Acme Corp',
              country: 'United States',
              address: '123 Main St',
              city: 'New York',
              state: 'NY',
              zipCode: '10001',
              customerSocialLinks: {},
              businessId: 'biz_01j...',
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const UpdateCustomerProfileImageDocs = () =>
  applyDecorators(
    ApiOperation({ summary: 'Update profile image key for a customer' }),
    ApiParam({
      name: 'customerId',
      description: 'Target customer ID',
      example: 'cus_01j...',
    }),
    ApiBody({ type: UpdateCustomerProfileImageDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Profile image updated successfully',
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
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Validation error',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to change this customer',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const DebounceCustomerSearchDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Debounce search customers by business',
      description:
        'Search customers for a business with debounced input. Returns matching customers or an empty array.',
    }),
    ApiParam({
      name: 'businessId',
      description: 'Business ID to search customers within',
      example: 'biz_01j...',
    }),
    ApiBody({ type: DebounceCustomerSearchDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customers found successfully',
      schema: {
        example: {
          data: [
            {
              id: 'cus_01j...',
              firstName: 'John',
              lastName: 'Doe',
              profileImageUrl: null,
            },
          ],
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to search customers',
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

export const ExportCustomersByBusinessDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Export all customers for a business as CSV',
      description:
        'Platform Owner, or Business Owner of the business. The file is streamed, so it works for any number of customers.',
    }),
    ApiParam({
      name: 'businessId',
      description: 'Business ID',
      example: 'biz_01j...',
    }),
    ApiProduces('text/csv'),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Customers exported successfully',
      content: {
        'text/csv': {
          schema: {
            type: 'string',
            example:
              'Customer ID,First Name,Last Name,Email,Additional Email,Primary Phone,Additional Phone,Company,Address,City,State,Zip Code,Country,Notes,Website,Instagram,Facebook,Tiktok,X,Youtube,LinkedIn,Additional Fields,Created At',
          },
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Only a Platform Owner or Business Owner may import or export customers, and only for their own business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const FindLatestBookingAnswersDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: "Get the custom field answers from a customer's latest booking",
      description:
        'The answers of the most recently made appointment or class seat that has any. `data` is null when the customer has none.',
    }),
    ApiParam({
      name: 'customerId',
      description: 'Customer ID',
      example: 'cus_01j...',
    }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'The latest answers, or null',
      schema: {
        example: {
          data: {
            bookingRef: 'BK3KX9M2P',
            title: 'Haircut',
            startTime: '2026-12-21T09:00:00.000Z',
            answers: [
              { label: 'Hair type', type: 'select', value: 'Wavy' },
              { label: 'SMS reminders', type: 'switch', value: 'true' },
            ],
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Customer not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description: 'Caller is not authorized to view this customer',
      type: PikslotsBaseErrorResponse,
    }),
  );

const IMPORT_EXAMPLE = {
  id: '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b',
  businessId: '01932b4a-5f3c-7e1d-b2a8-000000000001',
  status: 'processing',
  fileName: 'customers.csv',
  totalRows: 12000,
  processedRows: 4500,
  created: 4380,
  skipped: 100,
  failed: 20,
  issues: [
    { row: 7, kind: 'failed', errors: ['Email is not a valid email address'] },
    { row: 12, kind: 'skipped', errors: ['Same Email as row 3'] },
  ],
  issuesTruncated: false,
  error: null,
  createdAt: '2026-12-20T10:00:00.000Z',
  finishedAt: null,
};

export const CreateCustomerImportDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Create a customer CSV import and get its upload URL',
      description:
        'Platform Owner, or Business Owner of the business. Step 1 of 3. Returns a presigned PUT URL valid for one hour. Upload the CSV to it with `Content-Type: text/csv`, then call the start endpoint. A business can have one import in progress at a time.',
    }),
    ApiParam({ name: 'businessId', description: 'Business ID' }),
    ApiBody({ type: CreateCustomerImportDto }),
    ApiResponse({
      status: HttpStatus.CREATED,
      description: 'Import created',
      schema: {
        example: {
          data: {
            importId: IMPORT_EXAMPLE.id,
            uploadUrl: 'https://storage.example.com/…',
          },
          statusCode: 201,
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description: 'Not a .csv file, empty, or larger than 20 MB',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Only a Platform Owner or Business Owner may import or export customers, and only for their own business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'Another import is in progress for this business',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const StartCustomerImportDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Start processing an uploaded customer CSV',
      description:
        'Platform Owner, or Business Owner of the business. Step 2 of 3. Checks the uploaded file and queues it for the background import job. Only the person who created the import, or a Platform Owner, can start it.',
    }),
    ApiParam({ name: 'importId', description: 'Customer import ID' }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Import queued',
      schema: { example: { data: { message: 'success' }, statusCode: 200 } },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description:
        'The file was not uploaded, is empty or is too large; the import is marked failed',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Only a Platform Owner or Business Owner may import or export customers, and only for their own business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Import not found',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.CONFLICT,
      description: 'Already started, or the upload expired',
      type: PikslotsBaseErrorResponse,
    }),
  );

export const FindCustomerImportDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get the progress and result of a customer import',
      description:
        'Platform Owner, or Business Owner of the business. Step 3 of 3. Poll while status is `queued` or `processing`. `issues` lists skipped and failed rows with reasons; only the first 1,000 are kept (`issuesTruncated`).',
    }),
    ApiParam({ name: 'importId', description: 'Customer import ID' }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'The import',
      schema: { example: { data: IMPORT_EXAMPLE, statusCode: 200 } },
    }),
    ApiResponse({
      status: HttpStatus.FORBIDDEN,
      description:
        'Only a Platform Owner or Business Owner may import or export customers, and only for their own business',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.NOT_FOUND,
      description: 'Import not found',
      type: PikslotsBaseErrorResponse,
    }),
  );
