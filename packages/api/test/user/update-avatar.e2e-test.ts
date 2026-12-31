import { randomUUID } from 'node:crypto';
import { USER_ENDPOINTS } from '@pikslots/shared';

import { unique } from '../common/unique-id';
import { uploadImage } from '../common/image-upload';
import { s3ObjectExists } from '../common/s3-test-client';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  updateUserAvatar,
  tokenForRole,
} from './support/user-fixtures';

describe(`PATCH ${USER_ENDPOINTS.UPDATE_AVATAR}`, () => {
  const ctx = setupUserTestContext();

  const uploadAvatar = (token: string, businessId: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'avatar' }); // businessId is the target user's business

  const storedAvatar = async (userId: string) => {
    const row = await ctx.db
      .selectFrom('users')
      .select('avatar_url')
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    return row.avatar_url;
  };

  it('lets a Standard user update their own avatar, storing the raw S3 key', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const avatarKey = await uploadAvatar(token, businessId);

    const response = await updateUserAvatar(ctx, userId, avatarKey, token);

    expect(response.status).toBe(200);

    expect(await storedAvatar(userId)).toBe(avatarKey);
  });

  it('replaces a previously-set avatar key without erroring (old key delete is best-effort)', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const firstKey = await uploadAvatar(token, businessId);
    const secondKey = await uploadAvatar(token, businessId);

    await updateUserAvatar(ctx, userId, firstKey, token).then((res) =>
      expect(res.status).toBe(200),
    );

    const response = await updateUserAvatar(ctx, userId, secondKey, token);

    expect(response.status).toBe(200);
    expect(await storedAvatar(userId)).toBe(secondKey);
    expect(await s3ObjectExists(s3, firstKey)).toBe(false); // the replaced avatar is deleted
    expect(await s3ObjectExists(s3, secondKey)).toBe(true);
  });

  it("lets an Admin update another user's avatar within their own business", async () => {
    const { id: businessId } = await createBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Admin', businessId, admin.id);
    const avatarKey = await uploadAvatar(token, businessId);

    const response = await updateUserAvatar(ctx, userId, avatarKey, token);

    expect(response.status).toBe(200);
  });

  it('returns 400 for a made-up key and leaves the stored avatar alone', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const storedKey = await uploadAvatar(token, businessId);
    await updateUserAvatar(ctx, userId, storedKey, token).then((res) =>
      expect(res.status).toBe(200),
    );

    const response = await updateUserAvatar(
      ctx,
      userId,
      'businesses/x/evil.png',
      token,
    );

    expect(response.status).toBe(400);
    expect(await storedAvatar(userId)).toBe(storedKey);
    expect(await s3ObjectExists(s3, storedKey)).toBe(true); // a refused request deletes nothing
  });

  it('returns 400 for a key that another session uploaded', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const { id: businessId } = await createBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');
    const otherAdmin = await createStaffUser(ctx, businessId, 'Admin');
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const colleagueKey = await uploadAvatar(
      await tokenForRole(ctx, 'Admin', businessId, otherAdmin.id),
      businessId,
    ); // same business, same purpose, another person
    const before = await storedAvatar(userId);

    const response = await updateUserAvatar(
      ctx,
      userId,
      colleagueKey,
      await tokenForRole(ctx, 'Admin', businessId, admin.id),
    );

    expect(response.status).toBe(400);
    expect(await storedAvatar(userId)).toBe(before);
    expect(await s3ObjectExists(s3, colleagueKey)).toBe(true);
  });

  it('accepts the stored key sent back unchanged and keeps the object', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const { id: businessId } = await createBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const storedKey = await uploadAvatar(token, businessId);
    await updateUserAvatar(ctx, userId, storedKey, token).then((res) =>
      expect(res.status).toBe(200),
    );

    const response = await updateUserAvatar(
      ctx,
      userId,
      storedKey,
      await tokenForRole(ctx, 'Admin', businessId, admin.id), // any allowed session may send the stored key back
    );

    expect(response.status).toBe(200);
    expect(await storedAvatar(userId)).toBe(storedKey);
    expect(await s3ObjectExists(s3, storedKey)).toBe(true); // not deleted
  });

  it("returns 403 when a Standard user tries to update someone else's avatar", async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const otherStandard = await createStaffUser(ctx, businessId, 'Standard');
    const avatarKey = `${unique('e2e-biz')}/users/${userId}/avatar/photo.png`;

    const response = await updateUserAvatar(
      ctx,
      userId,
      avatarKey,
      await tokenForRole(ctx, 'Standard', businessId, otherStandard.id),
    );

    expect(response.status).toBe(403);
  });

  it('returns 404 for a user that does not exist', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');

    const response = await updateUserAvatar(
      ctx,
      randomUUID(),
      'some/key.png',
      await tokenForRole(ctx, 'Admin', businessId, admin.id),
    );

    expect(response.status).toBe(404);
  });

  it('returns 400 when avatarKey is an empty string', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

    const response = await updateUserAvatar(
      ctx,
      userId,
      '',
      await tokenForRole(ctx, 'Standard', businessId, userId),
    );

    expect(response.status).toBe(400);
  });
});
