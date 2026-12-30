import request from 'supertest';
import { BUSINESS_ENDPOINTS } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { endpointFor } from '../common/endpoint-path';
import { authHeader, tokenFor } from '../common/auth';
import { uploadImage } from '../common/image-upload';
import { s3ObjectExists } from '../common/s3-test-client';
import { setupBusinessTestContext } from './support/business-test-context';
import { createBusiness } from './support/business-fixtures';

describe(`PATCH ${BUSINESS_ENDPOINTS.UPDATE_BRAND_DETAILS_IMAGES}`, () => {
  const ctx = setupBusinessTestContext();

  const adminToken = (businessId: string) =>
    tokenFor(ctx.sessionCacheService, 'Admin', businessId);

  const uploadBanner = (token: string, businessId: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'banner_image' });

  const uploadLogo = (token: string, businessId: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'brand_logo' });

  const patchImages = (
    businessId: string,
    token: string,
    body: { bannerImageKey: string; brandLogoKey: string },
  ) =>
    request(ctx.app.getHttpServer())
      .patch(
        endpointFor(BUSINESS_ENDPOINTS.UPDATE_BRAND_DETAILS_IMAGES, businessId),
      )
      .set(authHeader(token))
      .send(body);

  const storedBrandDetail = async (businessId: string) => {
    const row = await ctx.db
      .selectFrom('businesses')
      .select('brand_detail')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    return row.brand_detail;
  };

  it('deletes the previous images from the real S3 bucket and keeps the new ones', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id); // one session uploads every image and stores them

    const oldBannerKey = await uploadBanner(token, business.id);
    const oldLogoKey = await uploadLogo(token, business.id);
    const newBannerKey = await uploadBanner(token, business.id);

    // First call establishes the "old" images as the business's current ones.
    await patchImages(business.id, token, {
      bannerImageKey: oldBannerKey,
      brandLogoKey: oldLogoKey,
    }).expect(200);

    expect(await s3ObjectExists(s3, oldBannerKey)).toBe(true);
    expect(await s3ObjectExists(s3, oldLogoKey)).toBe(true);

    // Second call replaces only the banner; the logo key is unchanged.
    const response = await patchImages(business.id, token, {
      bannerImageKey: newBannerKey,
      brandLogoKey: oldLogoKey,
    }).expect(200);

    expect(successBody(response).data).toEqual({
      message: 'success',
      oldBannerImageUrl: oldBannerKey,
      oldBrandLogoUrl: oldLogoKey,
    });

    expect(await s3ObjectExists(s3, oldBannerKey)).toBe(false); // really deleted
    expect(await s3ObjectExists(s3, newBannerKey)).toBe(true); // untouched
    expect(await s3ObjectExists(s3, oldLogoKey)).toBe(true); // unchanged, not deleted

    expect(await storedBrandDetail(business.id)).toMatchObject({
      bannerImageUrl: newBannerKey,
      brandLogoUrl: oldLogoKey,
    });
  });

  it('returns 400 for a made-up key and leaves the stored images alone', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id);
    const bannerKey = await uploadBanner(token, business.id);
    const logoKey = await uploadLogo(token, business.id);
    await patchImages(business.id, token, {
      bannerImageKey: bannerKey,
      brandLogoKey: logoKey,
    }).expect(200);
    const before = await storedBrandDetail(business.id);

    await patchImages(business.id, token, {
      bannerImageKey: 'businesses/x/evil.png',
      brandLogoKey: logoKey,
    }).expect(400);
    await patchImages(business.id, token, {
      bannerImageKey: bannerKey,
      brandLogoKey: 'businesses/x/evil.png',
    }).expect(400);

    expect(await storedBrandDetail(business.id)).toEqual(before);
    expect(await s3ObjectExists(s3, bannerKey)).toBe(true); // a refused request deletes nothing
    expect(await s3ObjectExists(s3, logoKey)).toBe(true);
  });

  it('returns 400 for a key that another session uploaded', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const colleague = await adminToken(business.id); // same business, same purposes, another person
    const colleagueBannerKey = await uploadBanner(colleague, business.id);
    const colleagueLogoKey = await uploadLogo(colleague, business.id);
    const token = await adminToken(business.id);
    const before = await storedBrandDetail(business.id);

    await patchImages(business.id, token, {
      bannerImageKey: colleagueBannerKey,
      brandLogoKey: '',
    }).expect(400);
    await patchImages(business.id, token, {
      bannerImageKey: '',
      brandLogoKey: colleagueLogoKey,
    }).expect(400);

    expect(await storedBrandDetail(business.id)).toEqual(before);
    expect(await s3ObjectExists(s3, colleagueBannerKey)).toBe(true);
    expect(await s3ObjectExists(s3, colleagueLogoKey)).toBe(true);
  });

  it('returns 400 for a logo upload sent as the banner', async () => {
    const business = await createBusiness(ctx);
    const token = await adminToken(business.id);
    const logoKey = await uploadLogo(token, business.id);
    const before = await storedBrandDetail(business.id);

    await patchImages(business.id, token, {
      bannerImageKey: logoKey,
      brandLogoKey: '',
    }).expect(400);

    expect(await storedBrandDetail(business.id)).toEqual(before);
  });

  it('accepts the stored keys sent back unchanged and keeps the objects', async () => {
    const business = await createBusiness(ctx);
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(business.id);
    const bannerKey = await uploadBanner(token, business.id);
    const logoKey = await uploadLogo(token, business.id);
    await patchImages(business.id, token, {
      bannerImageKey: bannerKey,
      brandLogoKey: logoKey,
    }).expect(200);

    await patchImages(
      business.id,
      await adminToken(business.id), // any allowed session may send the stored keys back
      { bannerImageKey: bannerKey, brandLogoKey: logoKey },
    ).expect(200);

    expect(await storedBrandDetail(business.id)).toMatchObject({
      bannerImageUrl: bannerKey,
      brandLogoUrl: logoKey,
    });
    expect(await s3ObjectExists(s3, bannerKey)).toBe(true); // not deleted
    expect(await s3ObjectExists(s3, logoKey)).toBe(true); // not deleted
  });
});
