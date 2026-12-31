import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { BUSINESS_ENDPOINTS } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { authHeader, tokenFor } from '../common/auth';
import { setupBusinessTestContext } from './support/business-test-context';
import { createBusiness, getBusiness } from './support/business-fixtures';

describe(`PATCH ${BUSINESS_ENDPOINTS.UPDATE_VISIBILITY}`, () => {
  const ctx = setupBusinessTestContext();
  let businessId: string;

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
  });

  it('updates visibility for an authorized role', async () => {
    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, businessId))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', businessId),
        ),
      )
      .send({ appearInSearchResults: true, onlineBookingEnabled: true })
      .expect(200);

    const body = await getBusiness(ctx, businessId);
    expect(body.data.appearInSearchResults).toBe(true);
  });

  it('new businesses take online bookings, and the owner can turn it off', async () => {
    const fresh = await createBusiness(ctx);
    expect((await getBusiness(ctx, fresh.id)).data.onlineBookingEnabled).toBe(
      true,
    );

    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, fresh.id))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Business Owner', fresh.id),
        ),
      )
      .send({ appearInSearchResults: false, onlineBookingEnabled: false })
      .expect(200);

    const body = await getBusiness(ctx, fresh.id);
    expect(body.data.onlineBookingEnabled).toBe(false);
  });

  // These guard/validation/not-found checks are generic RolesGuard and
  // ValidationPipe behavior (not specific to visibility), so they're only
  // exercised once here rather than duplicated across every PATCH endpoint.

  it('returns 404 for an unknown business', async () => {
    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, randomUUID()))
      .set(
        authHeader(await tokenFor(ctx.sessionCacheService, 'Platform Owner')),
      )
      .send({ appearInSearchResults: true, onlineBookingEnabled: true })
      .expect(404);
  });

  it('returns 400 when the payload fails validation', async () => {
    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, businessId))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send({
        appearInSearchResults: true,
        onlineBookingEnabled: 'not-a-boolean',
      })
      .expect(400);
  });

  // Business settings belong to one business: the :id in the URL must be the
  // caller's own business. Every PATCH endpoint runs the same check.
  it('returns 403 for an Admin or Business Owner of another business, and changes nothing', async () => {
    const other = await createBusiness(ctx);
    const before = (await getBusiness(ctx, businessId)).data;

    for (const role of ['Admin', 'Business Owner'] as const) {
      await request(ctx.app.getHttpServer())
        .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, businessId))
        .set(
          authHeader(await tokenFor(ctx.sessionCacheService, role, other.id)),
        )
        .send({
          appearInSearchResults: !before.appearInSearchResults,
          onlineBookingEnabled: !before.onlineBookingEnabled,
        })
        .expect(403);
    }

    const after = (await getBusiness(ctx, businessId)).data;
    expect(after.appearInSearchResults).toBe(before.appearInSearchResults);
    expect(after.onlineBookingEnabled).toBe(before.onlineBookingEnabled);
  });

  it('lets the Platform Owner update any business', async () => {
    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, businessId))
      .set(
        authHeader(await tokenFor(ctx.sessionCacheService, 'Platform Owner')),
      )
      .send({ appearInSearchResults: true, onlineBookingEnabled: true })
      .expect(200);
  });

  it('returns 403 for a role outside the allowed list', async () => {
    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_VISIBILITY, businessId))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Standard', businessId),
        ),
      )
      .send({ appearInSearchResults: true, onlineBookingEnabled: true })
      .expect(403);
  });
});
