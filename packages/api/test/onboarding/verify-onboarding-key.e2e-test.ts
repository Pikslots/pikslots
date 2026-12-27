import request from 'supertest';
import { ONBOARDING_ENDPOINTS } from '@pikslots/shared';

import { successBody, errorBody } from '../common/http-envelope';
import { setupOnboardingTestContext } from './support/onboarding-test-context';
import { completeOnboarding } from './support/onboarding-fixtures';

describe(`POST ${ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY}`, () => {
  const ctx = setupOnboardingTestContext();

  it('accepts the current key, however it is typed', async () => {
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();

    for (const typed of [
      onboardingKey,
      onboardingKey.toLowerCase(),
      onboardingKey.replace(/-/g, ' '),
    ]) {
      const response = await request(ctx.app.getHttpServer())
        .post(ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY)
        .send({ onboardingKey: typed })
        .expect(200);

      expect(successBody(response).data).toEqual({ valid: true });
    }
  });

  it('returns 403 for a wrong key', async () => {
    await ctx.onboardingKeyService.getOrCreate();

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY)
      .send({ onboardingKey: 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' })
      .expect(403);

    expect(errorBody(response).message).toBe('The onboarding key is not valid');
  });

  it('returns 409 once the install is set up', async () => {
    await completeOnboarding(ctx);
    const onboardingKey = await ctx.onboardingKeyService.getOrCreate();

    const response = await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY)
      .send({ onboardingKey })
      .expect(409);

    expect(errorBody(response).message).toBe(
      'This Pikslots install is already set up',
    );
  });

  it('returns 400 without a key', async () => {
    await request(ctx.app.getHttpServer())
      .post(ONBOARDING_ENDPOINTS.ONBOARDING_VERIFY_KEY)
      .send({})
      .expect(400);
  });
});
