import request from 'supertest';
import { ONBOARDING_ENDPOINTS } from '@pikslots/shared';

import { successBody, errorBody } from '../common/http-envelope';
import {
  reopenOnboarding,
  setupOnboardingTestContext,
} from './support/onboarding-test-context';
import {
  completeOnboarding,
  completePayload,
} from './support/onboarding-fixtures';

describe(`POST ${ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE}`, () => {
  const ctx = setupOnboardingTestContext();

  it('persists the platform owner and business rows in Postgres', async () => {
    const { response, payload, platformOwnerId, businessId } =
      await completeOnboarding(ctx);

    expect(successBody(response).data).toEqual({ message: 'success' });

    const platformOwner = await ctx.db
      .selectFrom('users')
      .selectAll()
      .where('id', '=', platformOwnerId)
      .executeTakeFirstOrThrow();

    expect(platformOwner.username).toBe(payload.platformOwner.username);
    expect(platformOwner.email).toBe(payload.platformOwner.email);
    expect(platformOwner.role).toBe('Platform Owner');
    expect(platformOwner.business_id).toBe(businessId);
    expect(platformOwner.created_by).toBe(platformOwnerId);

    const business = await ctx.db
      .selectFrom('businesses')
      .selectAll()
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();

    expect(business.slug).toBe(payload.business.slug);
    expect(business.name).toBe(payload.business.name);
    expect(business.industry).toBe(payload.business.industry);
    expect(business.owner_id).toBe(platformOwnerId);
    expect(business.status).toBe('pending_setup');
    expect(business.created_by).toBe(platformOwnerId);
  });

  it('returns 409 and creates nothing once the install is set up', async () => {
    await completeOnboarding(ctx);
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();
    const payload = completePayload(onboardingKey);

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send(payload)
      .expect(409);

    expect(errorBody(response).message).toBe(
      'This Pikslots install is already set up',
    );
    const created = await ctx.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', payload.platformOwner.email)
      .executeTakeFirst();
    expect(created).toBeUndefined();
  });

  it('returns 403 and creates nothing with a wrong onboarding key', async () => {
    await ctx.onboardingKeyService.getOrCreate();
    const payload = completePayload('AAAA-AAAA-AAAA-AAAA-AAAA-AAAA');

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send(payload)
      .expect(403);

    expect(errorBody(response).message).toBe('The onboarding key is not valid');
    const created = await ctx.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', payload.platformOwner.email)
      .executeTakeFirst();
    expect(created).toBeUndefined();
  });

  it('returns 400 without an onboarding key', async () => {
    const { onboardingKey: _, ...withoutKey } = completePayload('unused');

    await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send(withoutKey)
      .expect(400);
  });

  it('creates a Platform Owner even when the request asks for another role', async () => {
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();
    const payload = completePayload(onboardingKey);

    await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send({
        ...payload,
        platformOwner: { ...payload.platformOwner, role: 'Standard' },
      })
      .expect(201);

    const created = await ctx.db
      .selectFrom('users')
      .select(['id', 'role', 'business_id'])
      .where('email', '=', payload.platformOwner.email)
      .executeTakeFirstOrThrow();
    ctx.createdUserIds.push(created.id);
    ctx.createdBusinessIds.push(created.business_id);

    expect(created.role).toBe('Platform Owner');
  });

  it('uses the key up: it no longer matches once onboarding succeeds', async () => {
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();

    await completeOnboarding(ctx);

    expect(await ctx.onboardingKeyService.matches(onboardingKey)).toBe(false);
  });

  it('returns 409 when the platform owner email is already registered', async () => {
    const { payload } = await completeOnboarding(ctx);
    await reopenOnboarding(ctx); // the email stays taken
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send(
        completePayload(onboardingKey, {
          platformOwnerEmail: payload.platformOwner.email,
        }),
      )
      .expect(409);

    expect(errorBody(response).message).toBe(
      'A platform owner is already registered',
    );
  });

  it('returns 409 when the business slug is already taken', async () => {
    const { payload } = await completeOnboarding(ctx);
    await reopenOnboarding(ctx); // the slug stays taken
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send(
        completePayload(onboardingKey, {
          businessSlug: payload.business.slug,
        }),
      )
      .expect(409);

    expect(errorBody(response).statusCode).toBe(409);
  });

  it('returns 400 for an invalid payload', async () => {
    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_COMPLETE)
      .send({})
      .expect(400);

    expect(errorBody(response).statusCode).toBe(400);
    expect(typeof errorBody(response).message).toBe('string');
  });
});
