import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { S3_ENDPOINTS } from '@pikslots/shared';
import type {
  ImageUploadContentType,
  ImageUploadPurpose,
  PresignedUrlResponse,
} from '@pikslots/shared';
import { authHeader } from './auth';
import { successBody } from './http-envelope';
import type { SupertestResponse } from './http-envelope';

export const TINY_IMAGE = Buffer.from(
  'not really a png, storage does not care',
); // the API never reads image bytes

export interface ImageUploadContext {
  app: INestApplication<App>;
  createdS3Keys: string[];
}

export interface ImageUploadRequest {
  businessId: string;
  purpose: ImageUploadPurpose;
  contentType?: ImageUploadContentType;
  size?: number;
}

/** Asks the real endpoint for an upload URL, as the session behind `token`. */
export function requestImageUpload(
  ctx: ImageUploadContext,
  token: string,
  body: object,
): Promise<SupertestResponse> {
  return request(ctx.app.getHttpServer())
    .post(S3_ENDPOINTS.PRESIGNED_UPLOAD)
    .set(authHeader(token))
    .send(body);
}

/** Sends bytes to a signed upload URL the way a browser would, and returns the storage's status. */
export async function putToSignedUrl(
  url: string,
  body: Buffer,
  contentType: string,
): Promise<number> {
  const response = await fetch(url, {
    method: 'PUT',
    body: new Uint8Array(body),
    headers: { 'content-type': contentType },
  });
  return response.status;
}

/**
 * The whole upload a dashboard does: get a URL, send the file to storage,
 * and hand back the server-built key. Only the session behind `token` may
 * then store that key on a record.
 */
export async function uploadImage(
  ctx: ImageUploadContext,
  token: string,
  upload: ImageUploadRequest,
): Promise<string> {
  const contentType = upload.contentType ?? 'image/png';
  const response = await requestImageUpload(ctx, token, {
    businessId: upload.businessId,
    purpose: upload.purpose,
    contentType,
    size: upload.size ?? TINY_IMAGE.length,
  });

  if (response.status !== 200)
    throw new Error(
      `Upload URL request failed with ${response.status}: ${JSON.stringify(response.body)}`,
    );

  const { url, key } = successBody<PresignedUrlResponse>(response).data;
  const status = await putToSignedUrl(url, TINY_IMAGE, contentType);

  if (status !== 200)
    throw new Error(`Upload to storage failed with ${status}`);

  ctx.createdS3Keys.push(key);
  return key;
}
