import { randomUUID } from 'node:crypto';
import { CUSTOMER_ENDPOINTS } from '@pikslots/shared';

import { tokenFor } from '../common/auth';
import { uploadImage } from '../common/image-upload';
import { s3ObjectExists } from '../common/s3-test-client';
import { setupCustomerTestContext } from './support/customer-test-context';
import {
  createOwningBusiness,
  createCustomer,
  updateCustomerProfileImage,
  errorBody,
  successBody,
} from './support/customer-fixtures';

describe(`PATCH ${CUSTOMER_ENDPOINTS.UPDATE_PROFILE_IMAGE}`, () => {
  const ctx = setupCustomerTestContext();
  let businessId: string;

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
  });

  const adminToken = () =>
    tokenFor(ctx.sessionCacheService, 'Admin', businessId);

  const uploadProfileImage = (token: string) =>
    uploadImage(ctx, token, { businessId, purpose: 'profile_image' });

  const storedProfileImage = async (customerId: string) => {
    const row = await ctx.db
      .selectFrom('customers')
      .select('profile_image_url')
      .where('id', '=', customerId)
      .executeTakeFirstOrThrow();
    return row.profile_image_url;
  };

  it('deletes the previous image from the real S3 bucket once a new one is set', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken(); // one session uploads both images and stores them
    const oldKey = await uploadProfileImage(token);
    const newKey = await uploadProfileImage(token);

    // profileImageUrl starts at '' via the fixture default, so the first
    // update establishes oldKey as the "current" image without triggering
    // a delete (there's nothing previous to remove yet).
    const customer = await createCustomer(ctx, businessId);
    await updateCustomerProfileImage(
      ctx,
      customer.id,
      oldKey,
      'Admin',
      businessId,
      token,
    ).then((r) => expect(r.status).toBe(200));
    expect(await s3ObjectExists(s3, oldKey)).toBe(true);

    // Second update replaces oldKey with newKey; the old one should be
    // deleted for real, the new one left alone.
    const response = await updateCustomerProfileImage(
      ctx,
      customer.id,
      newKey,
      'Admin',
      businessId,
      token,
    );
    expect(response.status).toBe(200);
    expect(successBody(response).data).toEqual({ message: 'success' });

    expect(await s3ObjectExists(s3, oldKey)).toBe(false); // really deleted
    expect(await s3ObjectExists(s3, newKey)).toBe(true); // untouched

    expect(await storedProfileImage(customer.id)).toBe(newKey);
  });

  it('returns 400 for a made-up key and leaves the stored image alone', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken();
    const storedKey = await uploadProfileImage(token);
    const customer = await createCustomer(ctx, businessId);
    await updateCustomerProfileImage(
      ctx,
      customer.id,
      storedKey,
      'Admin',
      businessId,
      token,
    ).then((r) => expect(r.status).toBe(200));

    const response = await updateCustomerProfileImage(
      ctx,
      customer.id,
      'businesses/x/evil.png',
      'Admin',
      businessId,
      token,
    );

    expect(response.status).toBe(400);
    expect(await storedProfileImage(customer.id)).toBe(storedKey);
    expect(await s3ObjectExists(s3, storedKey)).toBe(true); // a refused request deletes nothing
  });

  it('returns 400 for a key that another session uploaded', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const colleagueKey = await uploadProfileImage(await adminToken()); // same business, same purpose, another person
    const customer = await createCustomer(ctx, businessId);
    const before = await storedProfileImage(customer.id);

    const response = await updateCustomerProfileImage(
      ctx,
      customer.id,
      colleagueKey,
      'Admin',
      businessId,
      await adminToken(),
    );

    expect(response.status).toBe(400);
    expect(await storedProfileImage(customer.id)).toBe(before);
    expect(await s3ObjectExists(s3, colleagueKey)).toBe(true);
  });

  it('accepts the stored key sent back unchanged and keeps the object', async () => {
    const s3 = { client: ctx.s3Client, bucket: ctx.s3Bucket };
    const token = await adminToken();
    const storedKey = await uploadProfileImage(token);
    const customer = await createCustomer(ctx, businessId);
    await updateCustomerProfileImage(
      ctx,
      customer.id,
      storedKey,
      'Admin',
      businessId,
      token,
    ).then((r) => expect(r.status).toBe(200));

    const response = await updateCustomerProfileImage(
      ctx,
      customer.id,
      storedKey,
      'Admin',
      businessId,
      await adminToken(), // any allowed session may send the stored key back
    );

    expect(response.status).toBe(200);
    expect(await storedProfileImage(customer.id)).toBe(storedKey);
    expect(await s3ObjectExists(s3, storedKey)).toBe(true); // not deleted
  });

  it('returns 404 updating the profile image of a customer that does not exist', async () => {
    const response = await updateCustomerProfileImage(
      ctx,
      randomUUID(),
      'e2e/customers/does-not-matter.txt',
      'Admin',
      businessId,
    );

    expect(response.status).toBe(404);
    expect(errorBody(response).message).toMatch(/not found/i);
  });

  it('denies a Standard user updating a profile image outside their own business', async () => {
    const customer = await createCustomer(ctx, businessId);

    const response = await updateCustomerProfileImage(
      ctx,
      customer.id,
      'e2e/customers/irrelevant.txt',
      'Standard',
      'a-different-business',
    );

    // This use case's message reads "Can not perform the operation Role
    // <role>" rather than including the word "unauthorized" like
    // register/edit/delete do — asserting on status is the stable check here.
    expect(response.status).toBe(401);
  });
});
