import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { SERVICE_ENDPOINTS } from '@pikslots/shared';
import { setupServiceTestContext } from './support/service.test.context';
import {
  createBusiness,
  createService,
  findServiceById,
} from './support/service.fixtures';
import { authHeader, tokenFor } from '../common/auth';
import { successBody } from '../common/http-envelope';
import { uploadImage } from '../common/image-upload';
import { s3ObjectExists } from '../common/s3-test-client';

describe(`PATCH ${SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR}`, () => {
  const ctx = setupServiceTestContext();

  const avatarUrl = (serviceId: string) =>
    SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(':serviceId', serviceId);

  const ownerToken = (businessId: string) =>
    tokenFor(ctx.sessionCacheService, 'Business Owner', businessId);

  const uploadAvatar = (token: string, businessId: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'service_avatar' });

  const patchAvatar = (serviceId: string, token: string, avatarKey: string) =>
    request(ctx.app.getHttpServer())
      .patch(avatarUrl(serviceId))
      .set(authHeader(token))
      .send({ avatarKey });

  it('updates the avatar, persists it, and deletes the previous object from S3 for real', async () => {
    const businessId = await createBusiness(ctx);
    const token = await ownerToken(businessId); // one session uploads both avatars and stores them
    const oldKey = await uploadAvatar(token, businessId);
    const newKey = await uploadAvatar(token, businessId);

    const serviceId = await createService(ctx, { businessId });
    await patchAvatar(serviceId, token, oldKey).expect(200); // the service starts without an avatar, so this sets the old one
    expect((await findServiceById(ctx, serviceId)).service_avatar).toBe(oldKey);

    const response = await patchAvatar(serviceId, token, newKey).expect(200);

    expect(successBody(response).data).toEqual({ message: 'success' });

    const row = await findServiceById(ctx, serviceId);
    expect(row.service_avatar).toBe(newKey);

    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        oldKey,
      ),
    ).toBe(false);
    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        newKey,
      ),
    ).toBe(true);
  });

  it('returns 400 for a made-up key and leaves the stored avatar alone', async () => {
    const businessId = await createBusiness(ctx);
    const token = await ownerToken(businessId);
    const storedKey = await uploadAvatar(token, businessId);
    const serviceId = await createService(ctx, { businessId });
    await patchAvatar(serviceId, token, storedKey).expect(200);

    await patchAvatar(serviceId, token, 'businesses/x/evil.png').expect(400);

    expect((await findServiceById(ctx, serviceId)).service_avatar).toBe(
      storedKey,
    );
    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        storedKey,
      ),
    ).toBe(true); // a refused request deletes nothing
  });

  it('returns 400 for a key that another session uploaded', async () => {
    const businessId = await createBusiness(ctx);
    const colleagueKey = await uploadAvatar(
      await ownerToken(businessId),
      businessId,
    ); // same business, same purpose, another person
    const serviceId = await createService(ctx, { businessId });
    const before = (await findServiceById(ctx, serviceId)).service_avatar;

    await patchAvatar(
      serviceId,
      await ownerToken(businessId),
      colleagueKey,
    ).expect(400);

    expect((await findServiceById(ctx, serviceId)).service_avatar).toBe(before);
    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        colleagueKey,
      ),
    ).toBe(true);
  });

  it('accepts the stored key sent back unchanged and keeps the object', async () => {
    const businessId = await createBusiness(ctx);
    const token = await ownerToken(businessId);
    const storedKey = await uploadAvatar(token, businessId);
    const serviceId = await createService(ctx, { businessId });
    await patchAvatar(serviceId, token, storedKey).expect(200);

    await patchAvatar(
      serviceId,
      await ownerToken(businessId), // any allowed session may send the stored key back
      storedKey,
    ).expect(200);

    expect((await findServiceById(ctx, serviceId)).service_avatar).toBe(
      storedKey,
    );
    expect(
      await s3ObjectExists(
        { client: ctx.s3Client, bucket: ctx.s3Bucket },
        storedKey,
      ),
    ).toBe(true); // not deleted
  });

  it('returns 404 for an unknown service id', async () => {
    const businessId = await createBusiness(ctx);

    const url = SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(
      ':serviceId',
      randomUUID(),
    );
    await request(ctx.app.getHttpServer())
      .patch(url)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send({ avatarKey: 'e2e/service/unknown/avatar.png' })
      .expect(404);
  });

  it('returns 401 when no Authorization header is sent', async () => {
    const businessId = await createBusiness(ctx);
    const serviceId = await createService(ctx, { businessId });

    const url = SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(
      ':serviceId',
      serviceId,
    );

    await request(ctx.app.getHttpServer())
      .patch(url)
      .send({ avatarKey: 'e2e/service/no-auth/avatar.png' })
      .expect(401);
  });

  it('returns 403 for a role outside the allowed list', async () => {
    const businessId = await createBusiness(ctx);
    const serviceId = await createService(ctx, { businessId });

    const url = SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(
      ':serviceId',
      serviceId,
    );

    await request(ctx.app.getHttpServer())
      .patch(url)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Enhanced', businessId),
        ),
      )
      .send({ avatarKey: 'e2e/service/no-access/avatar.png' })
      .expect(403);
  });

  it('returns 401 for a Business Owner updating a service outside their own business', async () => {
    const ownBusinessId = await createBusiness(ctx);
    const otherBusinessId = await createBusiness(ctx);
    const serviceId = await createService(ctx, { businessId: ownBusinessId });

    const url = SERVICE_ENDPOINTS.UPDATE_SERVICE_AVATAR.replace(
      ':serviceId',
      serviceId,
    );

    await request(ctx.app.getHttpServer())
      .patch(url)
      .set(
        authHeader(
          await tokenFor(
            ctx.sessionCacheService,
            'Business Owner',
            otherBusinessId,
          ),
        ),
      )
      .send({ avatarKey: 'e2e/service/other-business/avatar.png' })
      .expect(401);
  });
});
