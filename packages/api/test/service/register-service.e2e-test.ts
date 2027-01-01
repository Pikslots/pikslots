import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  SERVICE_ENDPOINTS,
  SERVICE_GROUP_ENDPOINTS,
  type RegisterServiceResponse,
} from '@pikslots/shared';
import { setupServiceTestContext } from './support/service.test.context';
import {
  createBusiness,
  createTeamMember,
  registerPayload,
} from './support/service.fixtures';
import { authHeader, tokenFor } from '../common/auth';
import { successBody, errorBody } from '../common/http-envelope';

describe(`POST ${SERVICE_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupServiceTestContext();

  it('persists a real service row for the business', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId });

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(201);

    const row = await ctx.db
      .selectFrom('services')
      .selectAll()
      .where('business_id', '=', businessId)
      .where('title', '=', payload.title)
      .executeTakeFirstOrThrow();
    ctx.createdServiceIds.push(row.id);

    expect(successBody<RegisterServiceResponse>(response).data).toEqual({
      message: 'success',
      id: row.id,
    });

    expect(row.business_id).toBe(businessId);
    expect(row.title).toBe(payload.title);
    expect(row.description).toBe(payload.description);
    expect(row.duration_in_mins).toBe(payload.durationInMins);
    expect(row.buffer_time_in_mins).toBe(payload.bufferTimeInMins);
    expect(row.cost).toBe(payload.cost);
    expect(row.is_hidden_from_booking_page).toBe(
      payload.isHiddenFromBookingPage,
    );
    expect(row.color_code).toBe(payload.colorCode);
    expect(row.is_deleted).toBe(false);
  });

  it.each([
    ['an empty description', { description: '' }],
    ['no description', { description: undefined }],
  ])('persists a service with %s as an empty string', async (_, override) => {
    const businessId = await createBusiness(ctx);
    const payload = {
      ...(await registerPayload(ctx, { businessId })),
      ...override,
    };

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(201);

    const row = await ctx.db
      .selectFrom('services')
      .selectAll()
      .where('business_id', '=', businessId)
      .where('title', '=', payload.title)
      .executeTakeFirstOrThrow();
    ctx.createdServiceIds.push(row.id);

    expect(row.description).toBe('');
  });

  it('allows a Platform Owner to register a service for any business', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId });

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(await tokenFor(ctx.sessionCacheService, 'Platform Owner')),
      )
      .send(payload)
      .expect(201);
  });

  it('returns 400 when no team member is assigned', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, {
      businessId,
      associatedUsers: [],
    });

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
    expect(errorBody(response).message).toContain('associatedUsers');

    const row = await ctx.db
      .selectFrom('services')
      .select('id')
      .where('business_id', '=', businessId)
      .where('title', '=', payload.title)
      .executeTakeFirst();

    expect(row).toBeUndefined();
  });

  it('returns 400 and saves nothing for a title that is only spaces', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId, title: '   ' });

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).message).toContain('title');
    const row = await ctx.db
      .selectFrom('services')
      .select('id')
      .where('business_id', '=', businessId)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('returns 400 for an invalid payload', async () => {
    const businessId = await createBusiness(ctx);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send({})
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
    expect(typeof errorBody(response).message).toBe('string');
  });

  it('returns 401 when no Authorization header is sent', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId });

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .send(payload)
      .expect(401);
  });

  it('returns 403 for a role outside the allowed list', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId });

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Enhanced', businessId),
        ),
      )
      .send(payload)
      .expect(403);
  });

  it('returns 403 for a Business Owner registering a service outside their own business', async () => {
    const ownBusinessId = await createBusiness(ctx);
    const otherBusinessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId: ownBusinessId });

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(
            ctx.sessionCacheService,
            'Business Owner',
            otherBusinessId,
          ),
        ),
      )
      .send(payload)
      .expect(403);
  });

  it('returns 400 when an assigned team member belongs to another business', async () => {
    const businessId = await createBusiness(ctx);
    const otherBusinessId = await createBusiness(ctx);
    const outsider = await createTeamMember(ctx, otherBusinessId);
    const payload = await registerPayload(ctx, {
      businessId,
      title: 'Service With Outsider',
      associatedUsers: [outsider],
    });

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(payload)
      .expect(400);

    expect(errorBody(response).message).toMatch(/same business/i);

    const row = await ctx.db
      .selectFrom('services')
      .select('id')
      .where('business_id', '=', businessId)
      .where('title', '=', payload.title)
      .executeTakeFirst();
    expect(row).toBeUndefined();
  });

  it('returns 400 when a service group belongs to another business', async () => {
    const businessId = await createBusiness(ctx);
    const otherBusinessId = await createBusiness(ctx);
    const groupName = `Other Business Group ${randomUUID().slice(0, 8)}`;

    await request(ctx.app.getHttpServer())
      .post(SERVICE_GROUP_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', otherBusinessId),
        ),
      )
      .send({
        name: groupName,
        businessId: otherBusinessId,
        associatedServices: [],
      })
      .expect(201);

    const group = await ctx.db
      .selectFrom('service_groups')
      .select('id')
      .where('business_id', '=', otherBusinessId)
      .where('name', '=', groupName)
      .executeTakeFirstOrThrow();

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send(
        await registerPayload(ctx, {
          businessId,
          associatedServiceGroups: [group.id],
        }),
      )
      .expect(400);

    expect(errorBody(response).message).toMatch(/same business/i);
  });

  it('returns 409 for a title the business already uses', async () => {
    const businessId = await createBusiness(ctx);
    const payload = await registerPayload(ctx, { businessId });
    const owner = authHeader(
      await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
    );

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(owner)
      .send(payload)
      .expect(201);

    const response = await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(owner)
      .send(payload)
      .expect(409);

    expect(errorBody(response).message).toContain(payload.title);
  });

  it.each([
    ['a fractional duration', { durationInMins: 30.5 }],
    ['a duration too large to store', { durationInMins: 3_000_000_000 }],
    ['a fractional buffer time', { bufferTimeInMins: 0.5 }],
    ['a fractional cost', { cost: 19.99 }],
    ['a cost too large to store', { cost: 3_000_000_000 }],
  ])('returns 400 for %s', async (_, override) => {
    const businessId = await createBusiness(ctx);
    const payload = {
      ...(await registerPayload(ctx, { businessId })),
      ...override,
    };

    await request(ctx.app.getHttpServer())
      .post(SERVICE_ENDPOINTS.REGISTER)
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send(payload)
      .expect(400);
  });
});
