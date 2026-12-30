import request from 'supertest';
import { ConfigService } from '@nestjs/config';
import { REVIEW_ENDPOINTS } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { errorBody } from '../common/http-envelope';
import { setupBookingTestContext } from '../booking/support/booking-test-context';
import { createOwningBusiness } from '../booking/support/booking-fixtures';
import type { Env } from '../../src/shared/config/env';
import { RateLimitSettings } from '../../src/shared/rate-limit/rate.limit.settings';

/**
 * Rate limits on the public review routes, counted in real Redis. The suite
 * runs with limits off (see load-test-env.ts), so this file switches them on
 * for itself.
 */
describe('Rate limits on the public review routes', () => {
  const ctx = setupBookingTestContext();
  const server = () => ctx.app.getHttpServer();

  let slug: string;
  let emailLimit: number;

  const requestLink = () =>
    request(server())
      .post(endpointFor(REVIEW_ENDPOINTS.REQUEST_LINK, { businessSlug: slug }))
      .send({ email: 'nobody@example.com' });

  const listReviews = () =>
    request(server()).get(
      endpointFor(REVIEW_ENDPOINTS.FIND_PUBLISHED, { businessSlug: slug }),
    );

  beforeAll(async () => {
    const businessId = await createOwningBusiness(ctx);
    const business = await ctx.db
      .selectFrom('businesses')
      .select('slug')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    slug = business.slug;
    emailLimit = ctx.app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('RATE_LIMIT_EMAIL_PER_IP_PER_HOUR', { infer: true });
    ctx.app.get(RateLimitSettings).enabled = true;
  });

  afterAll(() => {
    ctx.app.get(RateLimitSettings).enabled = false;
  });

  it('answers 429 once a caller asks for more review links than the hourly limit', async () => {
    for (let i = 0; i < emailLimit; i++) await requestLink().expect(202);

    const refused = await requestLink().expect(429);

    expect(errorBody(refused)).toMatchObject({
      statusCode: 429,
      message: 'Too many attempts. Try again later.',
    });
    expect(refused.headers['retry-after-emailperip']).toBeDefined();
  });

  it('keeps the other public routes open for that caller', async () => {
    await listReviews().expect(200);
  });

  it('counts nothing while limits are switched off', async () => {
    ctx.app.get(RateLimitSettings).enabled = false;

    await requestLink().expect(202);

    ctx.app.get(RateLimitSettings).enabled = true;
  });
});
