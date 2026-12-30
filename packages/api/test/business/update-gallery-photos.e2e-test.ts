import request from 'supertest';
import { BUSINESS_ENDPOINTS } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { authHeader, tokenFor } from '../common/auth';
import { uploadImage } from '../common/image-upload';
import { s3ObjectExists } from '../common/s3-test-client';
import { waitFor } from '../common/wait-for';
import { setupBusinessTestContext } from './support/business-test-context';
import { createBusiness, getBusiness } from './support/business-fixtures';

describe(`PATCH ${BUSINESS_ENDPOINTS.UPDATE_GALLERY_PHOTOS}`, () => {
  const ctx = setupBusinessTestContext();

  const adminToken = (businessId: string) =>
    tokenFor(ctx.sessionCacheService, 'Admin', businessId);

  const uploadPhoto = (token: string, businessId: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'gallery_photo' });

  const patchGallery = (
    businessId: string,
    token: string,
    galleryPhotosKeys: string[],
  ) =>
    request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_GALLERY_PHOTOS, businessId))
      .set(authHeader(token))
      .send({ galleryPhotosKeys });

  const storedGallery = async (businessId: string) => {
    const row = await ctx.db
      .selectFrom('businesses')
      .select('brand_appearance_details')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    return row.brand_appearance_details.gallaryPhotosUrls;
  };

  it('deletes gallery photos that were removed, from the real S3 bucket', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id); // one session uploads both photos and stores them
    const keptKey = await uploadPhoto(token, business.id);
    const removedKey = await uploadPhoto(token, business.id);

    await patchGallery(business.id, token, [keptKey, removedKey]).expect(200);

    await patchGallery(business.id, token, [keptKey]).expect(200);

    // deleteFile calls run via Promise.allSettled — poll briefly for them to land.
    await waitFor(async () => !(await s3ObjectExists(s3, removedKey)));

    expect(await s3ObjectExists(s3, removedKey)).toBe(false);
    expect(await s3ObjectExists(s3, keptKey)).toBe(true);

    const body = await getBusiness(ctx, business.id);
    const gallery = body.data.brandAppearanceDetails as {
      gallaryPhotosUrls: string[];
    };
    // The GET response maps stored keys through the real S3 service into
    // presigned download URLs, so the raw key shows up as a URL segment.
    expect(gallery.gallaryPhotosUrls).toHaveLength(1);
    expect(gallery.gallaryPhotosUrls[0]).toContain(keptKey);
  });

  it('returns 400 for a made-up key and leaves the stored gallery alone', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id);
    const storedKey = await uploadPhoto(token, business.id);
    await patchGallery(business.id, token, [storedKey]).expect(200);

    await patchGallery(business.id, token, ['businesses/x/evil.png']).expect(
      400,
    );
    await patchGallery(business.id, token, [
      storedKey,
      'businesses/x/evil.png',
    ]).expect(400); // one bad key refuses the whole list

    expect(await storedGallery(business.id)).toEqual([storedKey]);
    expect(await s3ObjectExists(s3, storedKey)).toBe(true); // a refused request deletes nothing
  });

  it('returns 400 for a key that another session uploaded', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const colleagueKey = await uploadPhoto(
      await adminToken(business.id),
      business.id,
    ); // same business, same purpose, another person
    const token = await adminToken(business.id);
    const ownKey = await uploadPhoto(token, business.id);

    await patchGallery(business.id, token, [ownKey, colleagueKey]).expect(400);

    expect(await storedGallery(business.id)).toEqual([]);
    expect(await s3ObjectExists(s3, colleagueKey)).toBe(true);
    expect(await s3ObjectExists(s3, ownKey)).toBe(true);
  });

  it('accepts the stored keys sent back unchanged and keeps the objects', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id);
    const firstKey = await uploadPhoto(token, business.id);
    const secondKey = await uploadPhoto(token, business.id);
    await patchGallery(business.id, token, [firstKey, secondKey]).expect(200);

    await patchGallery(
      business.id,
      await adminToken(business.id), // any allowed session may send the stored keys back
      [firstKey, secondKey],
    ).expect(200);

    expect(await storedGallery(business.id)).toEqual([firstKey, secondKey]);
    expect(await s3ObjectExists(s3, firstKey)).toBe(true); // not deleted
    expect(await s3ObjectExists(s3, secondKey)).toBe(true); // not deleted
  });
});
