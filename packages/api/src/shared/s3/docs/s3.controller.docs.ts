import { HttpStatus, applyDecorators } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';
import { GetPresignedUploadUrlDto } from '../dto/get.presigned.upload.url.dto';

export const GetPresignedUploadUrlDocs = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Get a presigned URL to upload an image',
      description:
        "The server builds the object key under the business, the purpose and the caller's own id, and returns it with the URL. Only that caller can then store the key on a record. The URL is valid for 15 minutes and only accepts the content type and size it was requested for.",
    }),
    ApiBody({ type: GetPresignedUploadUrlDto }),
    ApiResponse({
      status: HttpStatus.OK,
      description: 'Presigned upload URL generated successfully',
      schema: {
        example: {
          data: {
            url: 'https://s3.example.com/bucket/businesses/019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60/images/avatar/019f3a2c-9c44-7a10-b6d2-0e5f8a7c1b23/7c1d1b0e-3f0a-4d59-9d1c-2f4a1f7f6a10.png?X-Amz-Signature=...',
            key: 'businesses/019f3a2c-8b1e-7d4f-9a3b-c5e7f2814d60/images/avatar/019f3a2c-9c44-7a10-b6d2-0e5f8a7c1b23/7c1d1b0e-3f0a-4d59-9d1c-2f4a1f7f6a10.png',
          },
          statusCode: 200,
          timestamp: '2026-01-01T00:00:00.000Z',
        },
      },
    }),
    ApiResponse({
      status: HttpStatus.BAD_REQUEST,
      description:
        'Unknown purpose, a content type that is not an allowed image type, or a size over 10 MB',
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.UNAUTHORIZED,
      description: "The business is not the caller's own",
      type: PikslotsBaseErrorResponse,
    }),
    ApiResponse({
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      description: 'Infrastructure failure',
      type: PikslotsBaseErrorResponse,
    }),
  );
