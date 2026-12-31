import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { S3_ENDPOINTS, SERVICE_ENDPOINTS } from '@pikslots/shared';
import type { PresignedUrlResponse } from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { errorBody, successBody } from '../common/http-envelope';
import {
  putToSignedUrl,
  requestImageUpload,
  TINY_IMAGE,
  uploadImage,
} from '../common/image-upload';
import { unique } from '../common/unique-id';
import { s3ObjectExists } from '../common/s3-test-client';
import { setupServiceTestContext } from '../service/support/service.test.context';
import {
  createBusiness,
  createService,
  findServiceById,
} from '../service/support/service.fixtures';

describe(`POST ${S3_ENDPOINTS.PRESIGNED_UPLOAD}`, () => {
  const ctx = setupServiceTestContext();
  let businessId: string;
  let otherBusinessId: string;

  beforeAll(async () => {
    businessId = await createBusiness(ctx);
    otherBusinessId = await createBusiness(ctx);
  });

  const validBody = () => ({
    businessId,
    purpose: 'avatar',
    contentType: 'image/png',
    size: TINY_IMAGE.length,
  });

  it("returns a key the server built under the caller's business, purpose and id, and storage accepts the file", async () => {
    const userId = randomUUID();
    const token = await tokenFor(
      ctx.sessionCacheService,
      'Standard',
      businessId,
      userId,
    );

    const response = await requestImageUpload(ctx, token, validBody());

    expect(response.status).toBe(200);
    const { url, key } = successBody<PresignedUrlResponse>(response).data;
    expect(key).toMatch(
      new RegExp(
        `^businesses/${businessId}/images/avatar/${userId}/[0-9a-f-]{36}\\.png$`,
      ),
    );

    expect(await putToSignedUrl(url, TINY_IMAGE, 'image/png')).toBe(200);
    ctx.createdS3Keys.push(key);
    expect(
      await s3ObjectExists({ client: ctx.s3Client, bucket: ctx.s3Bucket }, key),
    ).toBe(true);
  });

  it('ignores a file name and path sent by the client', async () => {
    const token = await tokenFor(
      ctx.sessionCacheService,
      'Standard',
      businessId,
    );

    const response = await requestImageUpload(ctx, token, {
      ...validBody(),
      filename: '../../a.html',
      path: `businesses/${otherBusinessId}/avatars`,
    });

    expect(response.status).toBe(200);
    const { key } = successBody<PresignedUrlResponse>(response).data;
    expect(key.startsWith(`businesses/${businessId}/images/avatar/`)).toBe(
      true,
    );
    expect(key).not.toContain('a.html');
    expect(key).not.toContain(otherBusinessId);
  });

  it('refuses an upload URL for another business', async () => {
    const token = await tokenFor(ctx.sessionCacheService, 'Admin', businessId);

    const response = await requestImageUpload(ctx, token, {
      ...validBody(),
      businessId: otherBusinessId,
    });

    expect(response.status).toBe(403);
    expect(errorBody(response).message).toMatch(/another business/i);
  });

  it('lets the Platform Owner upload for any business', async () => {
    const token = await tokenFor(
      ctx.sessionCacheService,
      'Platform Owner',
      businessId,
    );

    const response = await requestImageUpload(ctx, token, {
      ...validBody(),
      businessId: otherBusinessId,
      purpose: 'brand_logo',
    });

    expect(response.status).toBe(200);
    expect(
      successBody<PresignedUrlResponse>(response).data.key.startsWith(
        `businesses/${otherBusinessId}/images/brand_logo/`,
      ),
    ).toBe(true);
  });

  it.each([
    ['an HTML content type', { contentType: 'text/html' }],
    ['an SVG content type', { contentType: 'image/svg+xml' }],
    ['an unknown purpose', { purpose: 'anything' }],
    ['a business id that is not a uuid', { businessId: '../other' }],
    ['a file over 10 MB', { size: 10 * 1024 * 1024 + 1 }],
    ['an empty file', { size: 0 }],
    ['a missing size', { size: undefined }],
  ])('returns 400 for %s', async (_label, overrides) => {
    const token = await tokenFor(ctx.sessionCacheService, 'Admin', businessId);

    const response = await requestImageUpload(ctx, token, {
      ...validBody(),
      ...overrides,
    });

    expect(response.status).toBe(400);
  });

  it('returns 401 without a session and 403 for a No Access user', async () => {
    await request(ctx.app.getHttpServer())
      .post(S3_ENDPOINTS.PRESIGNED_UPLOAD)
      .send(validBody())
      .expect(401);

    const token = await tokenFor(
      ctx.sessionCacheService,
      'No Access',
      businessId,
    );
    const response = await requestImageUpload(ctx, token, validBody());

    expect(response.status).toBe(403);
  });

  it('gives a URL that storage refuses for another content type or another size', async () => {
    const token = await tokenFor(
      ctx.sessionCacheService,
      'Standard',
      businessId,
    );
    const response = await requestImageUpload(ctx, token, validBody());
    const { url, key } = successBody<PresignedUrlResponse>(response).data;
    ctx.createdS3Keys.push(key); // nothing should land, but clean up if it does

    expect(await putToSignedUrl(url, TINY_IMAGE, 'text/html')).toBe(403);
    expect(
      await putToSignedUrl(
        url,
        Buffer.concat([TINY_IMAGE, TINY_IMAGE]),
        'image/png',
      ),
    ).toBe(403);
    expect(
      await s3ObjectExists({ client: ctx.s3Client, bucket: ctx.s3Bucket }, key),
    ).toBe(false);
  });

  describe('storing the key on a record', () => {
    const avatarUrl = (serviceId: string) =>
      SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(':serviceId', serviceId);

    it('accepts the key from the same person and refuses it from anyone else', async () => {
      const serviceId = await createService(ctx, {
        businessId,
        title: unique('service'),
      });
      const uploader = await tokenFor(
        ctx.sessionCacheService,
        'Admin',
        businessId,
      );
      const colleague = await tokenFor(
        ctx.sessionCacheService,
        'Admin',
        businessId,
      );
      const key = await uploadImage(ctx, uploader, {
        businessId,
        purpose: 'service_avatar',
      });

      await request(ctx.app.getHttpServer())
        .patch(avatarUrl(serviceId))
        .set(authHeader(colleague))
        .send({ avatarKey: key })
        .expect(400);
      expect((await findServiceById(ctx, serviceId)).service_avatar).toBe('');

      await request(ctx.app.getHttpServer())
        .patch(avatarUrl(serviceId))
        .set(authHeader(uploader))
        .send({ avatarKey: key })
        .expect(200);
      expect((await findServiceById(ctx, serviceId)).service_avatar).toBe(key);
    });

    it('refuses a key uploaded for another purpose or made up by the client', async () => {
      const serviceId = await createService(ctx, {
        businessId,
        title: unique('service'),
      });
      const token = await tokenFor(
        ctx.sessionCacheService,
        'Admin',
        businessId,
      );
      const avatarOfUser = await uploadImage(ctx, token, {
        businessId,
        purpose: 'avatar',
      });

      for (const avatarKey of [
        avatarOfUser,
        'businesses/x/evil.png',
        `businesses/${otherBusinessId}/images/service_avatar/${randomUUID()}/${randomUUID()}.png`,
        `businesses/${businessId}/customer-imports/${randomUUID()}.csv`,
      ]) {
        const response = await request(ctx.app.getHttpServer())
          .patch(avatarUrl(serviceId))
          .set(authHeader(token))
          .send({ avatarKey });

        expect(response.status).toBe(400);
      }

      expect((await findServiceById(ctx, serviceId)).service_avatar).toBe('');
      expect(
        await s3ObjectExists(
          { client: ctx.s3Client, bucket: ctx.s3Bucket },
          avatarOfUser,
        ),
      ).toBe(true); // a refused key is never deleted
    });

    it("refuses a Platform Owner's key for one business on a record of another", async () => {
      const serviceId = await createService(ctx, {
        businessId,
        title: unique('service'),
      });
      const token = await tokenFor(
        ctx.sessionCacheService,
        'Platform Owner',
        businessId,
      );
      const key = await uploadImage(ctx, token, {
        businessId: otherBusinessId,
        purpose: 'service_avatar',
      });

      await request(ctx.app.getHttpServer())
        .patch(avatarUrl(serviceId))
        .set(authHeader(token))
        .send({ avatarKey: key })
        .expect(400);
    });
  });
});
