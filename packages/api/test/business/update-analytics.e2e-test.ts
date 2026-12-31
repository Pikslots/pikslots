import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  BUSINESS_ENDPOINTS,
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
} from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { authHeader, tokenFor } from '../common/auth';
import { errorBody, successBody } from '../common/http-envelope';
import { setupBusinessTestContext } from './support/business-test-context';
import { createBusiness, getBusiness } from './support/business-fixtures';

// The e2e env leaves UMAMI_SCRIPT_HOSTS unset, so only Umami Cloud is allowed.
const WEBSITE_ID = '94db1cb1-74f4-4a40-ad6c-962362670409';

interface Umami {
  websiteId: string;
  scriptUrl: string;
}

describe(`PATCH ${BUSINESS_ENDPOINTS.UPDATE_ANALYTICS}`, () => {
  const ctx = setupBusinessTestContext();
  let businessId: string;
  let slug: string;

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
    slug = business.slug;
  });

  async function patch(umami: Umami) {
    return request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_ANALYTICS, businessId))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send({ umami });
  }

  async function publicAnalytics(): Promise<Umami> {
    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointFor(
          PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_BOOKING_PAGE_DETAILS,
          { businessSlug: slug },
        ),
      )
      .expect(200);
    return successBody<{ business: { analytics: { umami: Umami } } }>(response)
      .data.business.analytics.umami;
  }

  it('starts with analytics off', async () => {
    const body = await getBusiness(ctx, businessId);
    expect(body.data.analytics).toEqual({
      umami: { websiteId: '', scriptUrl: '' },
    });
    expect(await publicAnalytics()).toEqual({ websiteId: '', scriptUrl: '' });
  });

  it('saves a website ID and gives the booking page the Umami Cloud script', async () => {
    await patch({ websiteId: WEBSITE_ID, scriptUrl: '' }).then((r) =>
      expect(r.status).toBe(200),
    );

    const body = await getBusiness(ctx, businessId);
    expect(body.data.analytics).toEqual({
      umami: { websiteId: WEBSITE_ID, scriptUrl: '' },
    });
    expect(await publicAnalytics()).toEqual({
      websiteId: WEBSITE_ID,
      scriptUrl: 'https://cloud.umami.is/script.js',
    });
  });

  it('refuses a script on a host the platform does not allow', async () => {
    const response = await patch({
      websiteId: WEBSITE_ID,
      scriptUrl: 'https://evil.example.net/script.js',
    });

    expect(response.status).toBe(400);
    expect(errorBody(response).message).toContain('cloud.umami.is');
    expect(await publicAnalytics()).toEqual({
      websiteId: WEBSITE_ID,
      scriptUrl: 'https://cloud.umami.is/script.js',
    });
  });

  it("refuses an Admin of another business, so nobody can add a tracker to someone else's page", async () => {
    const other = await createBusiness(ctx);

    await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_ANALYTICS, businessId))
      .set(
        authHeader(await tokenFor(ctx.sessionCacheService, 'Admin', other.id)),
      )
      .send({ umami: { websiteId: randomUUID(), scriptUrl: '' } })
      .expect(403);

    expect((await publicAnalytics()).websiteId).toBe(WEBSITE_ID);
  });

  it('refuses a website ID that is not a UUID', async () => {
    const response = await patch({ websiteId: 'my-site', scriptUrl: '' });
    expect(response.status).toBe(400);
  });

  it('refuses a body without the umami settings', async () => {
    const response = await request(ctx.app.getHttpServer())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_ANALYTICS, businessId))
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .send({});
    expect(response.status).toBe(400);
  });

  it('turns analytics off with an empty website ID', async () => {
    await patch({ websiteId: '', scriptUrl: '' }).then((r) =>
      expect(r.status).toBe(200),
    );
    expect(await publicAnalytics()).toEqual({ websiteId: '', scriptUrl: '' });
  });

  it('does not give the booking page a saved script that is no longer allowed', async () => {
    // As if the platform removed a host from UMAMI_SCRIPT_HOSTS after it was saved.
    await ctx.db
      .updateTable('businesses')
      .set({
        analytics: {
          umami: {
            websiteId: WEBSITE_ID,
            scriptUrl: 'https://analytics.example.com/script.js',
          },
        },
      })
      .where('id', '=', businessId)
      .execute();

    expect(await publicAnalytics()).toEqual({ websiteId: '', scriptUrl: '' });
  });
});
