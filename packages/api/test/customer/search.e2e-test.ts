import request from 'supertest';
import type { UserRole } from '@pikslots/domain';
import { CUSTOMER_ENDPOINTS } from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { authHeader, tokenFor } from '../common/auth';
import { setupCustomerTestContext } from './support/customer-test-context';
import {
  createOwningBusiness,
  createCustomer,
  successBody,
} from './support/customer-fixtures';

describe(`POST ${CUSTOMER_ENDPOINTS.DEBOUNCE_CUSTOMER_SEARCH_BY_BUSINESS}`, () => {
  const ctx = setupCustomerTestContext();

  const search = async (
    businessId: string,
    searchString: string,
    role: UserRole,
    actingBusinessId: string | null,
  ) =>
    request(ctx.app.getHttpServer())
      .post(
        endpointFor(CUSTOMER_ENDPOINTS.DEBOUNCE_CUSTOMER_SEARCH_BY_BUSINESS, {
          businessId,
        }),
      )
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, role, actingBusinessId),
        ),
      )
      .send({ searchString });

  it("finds a customer of the caller's own business, also for a Standard member", async () => {
    const businessId = await createOwningBusiness(ctx);
    const customer = await createCustomer(ctx, businessId, {
      firstName: 'Searchable',
    });

    const response = await search(
      businessId,
      'searchab',
      'Standard',
      businessId,
    );

    expect(response.status).toBe(200);
    expect(
      successBody<Array<Record<string, unknown>>>(response).data.map(
        (c) => c.id,
      ),
    ).toEqual([customer.id]);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
    'refuses a %s searching the customers of a business that is not theirs',
    async (role) => {
      const businessId = await createOwningBusiness(ctx);
      const otherBusinessId = await createOwningBusiness(ctx);
      await createCustomer(ctx, businessId, { firstName: 'Private' });

      const response = await search(
        businessId,
        'private',
        role,
        otherBusinessId,
      );

      expect(response.status).toBe(403);
      expect(JSON.stringify(response.body)).not.toContain('Private');
    },
  );

  it('lets a Platform Owner search any business', async () => {
    const businessId = await createOwningBusiness(ctx);
    const customer = await createCustomer(ctx, businessId, {
      firstName: 'Findable',
    });

    const response = await search(
      businessId,
      'findable',
      'Platform Owner',
      null,
    );

    expect(response.status).toBe(200);
    expect(
      successBody<Array<Record<string, unknown>>>(response).data.map(
        (c) => c.id,
      ),
    ).toEqual([customer.id]);
  });
});
