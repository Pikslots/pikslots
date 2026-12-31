import { CLASS_GROUP_ENDPOINTS } from '@pikslots/shared';

import { setupClassGroupTestContext } from './support/class-group-test-context';
import {
  createOwningBusiness,
  createClassGroup,
  deleteClassGroup,
  findAllClassGroupsByBusiness,
  successBody,
} from './support/class-group-fixtures';

describe(`GET ${CLASS_GROUP_ENDPOINTS.FIND_ALL_BY_BUSINESS}`, () => {
  const ctx = setupClassGroupTestContext();

  it('lists only active groups for the business, hard-deleted rows excluded', async () => {
    const businessId = await createOwningBusiness(ctx);
    const kept = await createClassGroup(ctx, businessId, { name: 'Kept' });
    const removed = await createClassGroup(ctx, businessId, {
      name: 'Removed',
    });
    await deleteClassGroup(ctx, removed.id, 'Admin', businessId).then((r) =>
      expect(r.status).toBe(200),
    );
    ctx.createdClassGroupIds = ctx.createdClassGroupIds.filter(
      (id) => id !== removed.id,
    );

    const response = await findAllClassGroupsByBusiness(
      ctx,
      businessId,
      'Admin',
    );
    expect(response.status).toBe(200);

    const body = successBody<Array<Record<string, unknown>>>(response);
    const ids = body.data.map((g) => g.id);
    expect(ids).toContain(kept.id);
    expect(ids).not.toContain(removed.id);
  });

  it('returns an empty list for a business with no class groups', async () => {
    const businessId = await createOwningBusiness(ctx);

    const response = await findAllClassGroupsByBusiness(
      ctx,
      businessId,
      'Admin',
    );
    expect(response.status).toBe(200);
    expect(successBody<Array<unknown>>(response).data).toEqual([]);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
    'refuses a %s listing the class groups of a business that is not theirs',
    async (role) => {
      const businessId = await createOwningBusiness(ctx);
      const otherBusinessId = await createOwningBusiness(ctx);
      await createClassGroup(ctx, businessId, { name: 'Not-For-Outsiders' });

      const response = await findAllClassGroupsByBusiness(
        ctx,
        businessId,
        role,
        otherBusinessId,
      );

      expect(response.status).toBe(403);
    },
  );
});
