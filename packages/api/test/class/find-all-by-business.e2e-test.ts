import { CLASS_ENDPOINTS } from '@pikslots/shared';

import { setupClassTestContext } from './support/class-test-context';
import {
  createOwningBusiness,
  createClass,
  deleteClass,
  findAllClassesByBusiness,
  successBody,
} from './support/class-fixtures';

describe(`GET ${CLASS_ENDPOINTS.FIND_ALL_BY_BUSINESS}`, () => {
  const ctx = setupClassTestContext();

  it('lists only active classes for the business, hard-deleted rows excluded', async () => {
    const businessId = await createOwningBusiness(ctx);
    const kept = await createClass(ctx, businessId, { title: 'Kept' });
    const removed = await createClass(ctx, businessId, { title: 'Removed' });
    await deleteClass(ctx, removed.id, 'Admin', businessId).then((r) =>
      expect(r.status).toBe(200),
    );
    ctx.createdClassIds = ctx.createdClassIds.filter((id) => id !== removed.id);

    const response = await findAllClassesByBusiness(ctx, businessId, 'Admin');
    expect(response.status).toBe(200);

    const body = successBody<Array<Record<string, unknown>>>(response);
    const ids = body.data.map((c) => c.id);
    expect(ids).toContain(kept.id);
    expect(ids).not.toContain(removed.id);
  });

  it('returns an empty list for a business with no classes', async () => {
    const businessId = await createOwningBusiness(ctx);

    const response = await findAllClassesByBusiness(ctx, businessId, 'Admin');
    expect(response.status).toBe(200);
    expect(successBody<Array<unknown>>(response).data).toEqual([]);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
    'refuses a %s listing the classes of a business that is not theirs',
    async (role) => {
      const businessId = await createOwningBusiness(ctx);
      const otherBusinessId = await createOwningBusiness(ctx);
      await createClass(ctx, businessId, { title: 'Not-For-Outsiders' });

      const response = await findAllClassesByBusiness(
        ctx,
        businessId,
        role,
        otherBusinessId, // caller's token business != the businessId being queried
      );

      expect(response.status).toBe(401);
    },
  );
});
