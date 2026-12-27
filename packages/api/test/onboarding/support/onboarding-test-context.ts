import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { Kysely } from 'kysely';

import type { PikSlotsDatabase } from '../../../src/shared/database/schema';
import type { SessionCacheService } from '../../../src/shared/cache/session/session.cache.service';
import { OnboardingKeyService } from '../../../src/shared/cache/onboarding-key/onboarding.key.service';
import {
  createRealInfraTestApp,
  closeRealInfraTestApp,
} from '../../common/real-infra-test-app';

export interface OnboardingTestContext {
  app: INestApplication<App>;
  db: Kysely<PikSlotsDatabase>;
  sessionCacheService: SessionCacheService;
  sentEmails: jest.Mock;
  onboardingKeyService: OnboardingKeyService;
  /** Every user/business created by onboarding must be pushed here so afterAll can delete it for real. */
  createdUserIds: string[];
  createdBusinessIds: string[];
  /** Platform owners from other suites, set aside so onboarding is open; afterAll gives them their role back. */
  setAsidePlatformOwnerIds: string[];
}

/**
 * Onboarding only runs while no platform owner exists. Turns every current one into a Business
 * Owner, so the install looks new again while their email, username and business stay taken.
 */
export async function reopenOnboarding(
  ctx: OnboardingTestContext,
): Promise<void> {
  const platformOwners = await ctx.db
    .selectFrom('users')
    .select('id')
    .where('role', '=', 'Platform Owner')
    .execute();

  if (platformOwners.length === 0) return;

  const ids = platformOwners.map((row) => row.id);
  await ctx.db
    .updateTable('users')
    .set({ role: 'Business Owner' })
    .where('id', 'in', ids)
    .execute();

  ctx.setAsidePlatformOwnerIds.push(
    ...ids.filter((id) => !ctx.createdUserIds.includes(id)),
  );
}

/**
 * Startup/teardown for the Onboarding module's e2e suite: boots the real app
 * against real infra (Postgres via Kysely, Redis-backed BullMQ) and registers
 * the beforeAll/afterAll hooks for whichever describe block calls it.
 *
 * Onboarding writes 2 users + 1 business, so cleanup deletes the business
 * first (businesses.owner_id FKs users.id) and then the users.
 */
export function setupOnboardingTestContext(): OnboardingTestContext {
  jest.setTimeout(30000);

  const ctx: OnboardingTestContext = {
    createdUserIds: [],
    createdBusinessIds: [],
    setAsidePlatformOwnerIds: [],
  } as unknown as OnboardingTestContext;

  beforeAll(async () => {
    const infra = await createRealInfraTestApp();
    ctx.app = infra.app;
    ctx.db = infra.db;
    ctx.sessionCacheService = infra.sessionCacheService;
    ctx.sentEmails = infra.sentEmails;
    ctx.onboardingKeyService = infra.app.get(OnboardingKeyService);
  });

  beforeEach(async () => {
    await reopenOnboarding(ctx);
  });

  afterAll(async () => {
    if (ctx.setAsidePlatformOwnerIds.length > 0) {
      await ctx.db
        .updateTable('users')
        .set({ role: 'Platform Owner' })
        .where('id', 'in', ctx.setAsidePlatformOwnerIds)
        .execute();
    }

    if (ctx.createdBusinessIds.length > 0) {
      await ctx.db
        .deleteFrom('businesses')
        .where('id', 'in', ctx.createdBusinessIds)
        .execute();
    }

    if (ctx.createdUserIds.length > 0) {
      await ctx.db
        .deleteFrom('users')
        .where('id', 'in', ctx.createdUserIds)
        .execute();
    }

    await closeRealInfraTestApp({ app: ctx.app });
  });

  return ctx;
}
