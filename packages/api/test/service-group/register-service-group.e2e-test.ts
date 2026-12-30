import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { SERVICE_GROUP_ENDPOINTS } from '@pikslots/shared';

import { authHeader } from '../common/auth';
import { errorBody } from '../common/http-envelope';
import { setupServiceGroupTestContext } from './support/service-group-test-context';
import {
  createBusiness,
  registerServiceGroup,
  tokenForRole,
} from './support/service-group-fixtures';

describe(`POST ${SERVICE_GROUP_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupServiceGroupTestContext();

  it('persists a real row in Postgres', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id, name } = await registerServiceGroup(ctx, businessId);

    const row = await ctx.db
      .selectFrom('service_groups')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();

    expect(row.name).toBe(name);
    expect(row.business_id).toBe(businessId);
    expect(row.is_deleted).toBe(false);
  });

  it('returns 400 when a listed service is not part of the business', async () => {
    const { id: businessId } = await createBusiness(ctx);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .send({
        name: `Unknown Services ${randomUUID().slice(0, 8)}`,
        businessId,
        associatedServices: [randomUUID(), randomUUID()], // real uuid shapes, not services of this business
      })
      .expect(400);

    expect(errorBody(response).message).toMatch(/same business/i);
  });

  it('returns 401 for an Admin registering a group under another business', async () => {
    const { id: ownBusinessId } = await createBusiness(ctx);
    const { id: otherBusinessId } = await createBusiness(ctx);
    const name = `Cross Business ${randomUUID().slice(0, 8)}`;

    await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Admin', ownBusinessId)))
      .send({ name, businessId: otherBusinessId, associatedServices: [] })
      .expect(401);

    const row = await ctx.db
      .selectFrom('service_groups')
      .select('id')
      .where('business_id', '=', otherBusinessId)
      .where('name', '=', name)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('returns 409 when registering a second group with the same name in the same business', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { name } = await registerServiceGroup(ctx, businessId);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .send({ name, businessId, associatedServices: [] })
      .expect(409);

    expect(errorBody(response).statusCode).toBe(409);
  });

  it('allows the same name to be reused in a different business', async () => {
    const { id: businessIdA } = await createBusiness(ctx);
    const { id: businessIdB } = await createBusiness(ctx);
    const { name } = await registerServiceGroup(ctx, businessIdA);

    await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessIdB)))
      .send({ name, businessId: businessIdB, associatedServices: [] })
      .expect(201);
  });

  it('returns 400 for an invalid payload (non-uuid in associatedServices)', async () => {
    const { id: businessId } = await createBusiness(ctx);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .send({
        name: 'Invalid Group',
        businessId,
        associatedServices: ['not-a-uuid'],
      })
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
  });

  it('returns 403 for a Standard user (registration is Admin+ only)', async () => {
    const { id: businessId } = await createBusiness(ctx);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(authHeader(await tokenForRole(ctx, 'Standard', businessId)))
      .send({ name: 'Nope', businessId, associatedServices: [] })
      .expect(403);

    expect(errorBody(response).statusCode).toBe(403);
  });

  it('returns 401 with no auth token', async () => {
    const { id: businessId } = await createBusiness(ctx);

    await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .send({ name: 'Nope', businessId, associatedServices: [] })
      .expect(401);
  });
});
