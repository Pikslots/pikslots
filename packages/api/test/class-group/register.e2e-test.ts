import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';
import { CLASS_GROUP_ENDPOINTS } from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { setupClassGroupTestContext } from './support/class-group-test-context';
import {
  createOwningBusiness,
  createClassGroup,
  registerClassGroupPayload,
  errorBody,
} from './support/class-group-fixtures';

describe(`POST ${CLASS_GROUP_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupClassGroupTestContext();
  let businessId: string;

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
  });

  it('registers a class group and persists it for real', async () => {
    const group = await createClassGroup(ctx, businessId, {
      name: 'Morning-Classes-Register',
    });

    const row = await ctx.db
      .selectFrom('class_groups')
      .selectAll()
      .where('id', '=', group.id)
      .executeTakeFirstOrThrow();
    expect(row.business_id).toBe(businessId);
    expect(row.is_deleted).toBe(false);
  });

  it('allows a Business Owner to register within their own business', async () => {
    await createClassGroup(
      ctx,
      businessId,
      { name: 'BO-Own-Business-Group' },
      'Business Owner',
    );
  });

  it('rejects a second group with the same name in the same business (real DB unique index)', async () => {
    const name = 'Duplicate-Group-Name';
    await createClassGroup(ctx, businessId, { name });

    const payload = registerClassGroupPayload(businessId, { name });
    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(payload)
      .expect(409);

    expect(errorBody(response).message).toMatch(/already exists/i);
  });

  it('allows the same name to be reused across two different businesses', async () => {
    const otherBusinessId = await createOwningBusiness(ctx);
    const name = 'Shared-Name-Across-Businesses';

    await createClassGroup(ctx, businessId, { name });
    await createClassGroup(ctx, otherBusinessId, { name });
  });

  it('forbids an Enhanced user from calling register at all (route-level role guard)', async () => {
    const payload = registerClassGroupPayload(businessId, {
      name: 'Enhanced-Blocked',
    });
    await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Enhanced', businessId),
        ),
      )
      .send(payload)
      .expect(403);
  });

  it('returns 400 for an invalid payload', async () => {
    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send({})
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
  });

  it('returns 400 for a businessId that is not a uuid', async () => {
    const payload = registerClassGroupPayload('not-a-real-uuid', {
      name: 'Garbage-BusinessId-Attempt',
    });

    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
  });

  it('refuses a Business Owner registering a class group under another business', async () => {
    const targetBusinessId = await createOwningBusiness(ctx);
    const payload = registerClassGroupPayload(targetBusinessId, {
      name: 'Cross-Tenant-Write-Refused',
    });

    await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(403);

    const row = await ctx.db
      .selectFrom('class_groups')
      .select('id')
      .where('business_id', '=', targetBusinessId)
      .where('name', '=', payload.name)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('returns 400 when a listed class is not part of the business', async () => {
    const payload = registerClassGroupPayload(businessId, {
      associatedClasses: [uuidv7()], // a real v7 shape, not a class of this business
    });

    const response = await request(ctx.app.getHttpServer())
      .post(CLASS_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).message).toMatch(/same business/i);
  });
});
