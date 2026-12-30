import { USER_ENDPOINTS } from '@pikslots/shared';

import { successBody } from '../common/http-envelope';
import { setupUserTestContext } from './support/user-test-context';
import {
  createBusiness,
  createStaffUser,
  getBusinessUsers,
  getUsersByRole,
  getAllBusinessOwners,
  tokenForRole,
} from './support/user-fixtures';

describe('business/role user queries', () => {
  const ctx = setupUserTestContext();

  describe(`GET ${USER_ENDPOINTS.BUSINESS_USERS}`, () => {
    it("returns the business's own user roster", async () => {
      const { id: businessId, ownerId } = await createBusiness(ctx);
      const { id: adminId } = await createStaffUser(ctx, businessId, 'Admin');

      const response = await getBusinessUsers(
        ctx,
        businessId,
        await tokenForRole(ctx, 'Business Owner', businessId, ownerId),
      );

      expect(response.status).toBe(200);
      const data = successBody<Record<string, unknown>[]>(response).data;
      const ids = data.map((u) => u.id);
      expect(ids).toEqual(expect.arrayContaining([ownerId, adminId]));
    });

    it("returns only the caller's own entry for a Standard user", async () => {
      const { id: businessId } = await createBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      await createStaffUser(ctx, businessId, 'Standard'); // another user, should NOT show up

      const response = await getBusinessUsers(
        ctx,
        businessId,
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(200);
      const data = successBody<Record<string, unknown>[]>(response).data;
      expect(data).toEqual([expect.objectContaining({ id: userId })]);
    });

    it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
      "refuses a %s of business A asking for business B's team",
      async (role) => {
        const { id: businessA } = await createBusiness(ctx);
        const { id: businessB } = await createBusiness(ctx);
        const callerOfA = await createStaffUser(ctx, businessA, 'Admin');

        const response = await getBusinessUsers(
          ctx,
          businessB,
          await tokenForRole(ctx, role, businessA, callerOfA.id),
        );

        expect(response.status).toBe(401);
      },
    );

    it('lets a Platform Owner read the team of a business they are not in', async () => {
      const { id: businessB, ownerId: ownerOfB } = await createBusiness(ctx);

      const response = await getBusinessUsers(
        ctx,
        businessB,
        await tokenForRole(ctx, 'Platform Owner'),
      );

      expect(response.status).toBe(200);
      const data = successBody<Record<string, unknown>[]>(response).data;
      expect(data).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: ownerOfB })]),
      );
    });
  });

  describe(`GET ${USER_ENDPOINTS.BY_ROLE}`, () => {
    it('lets a Platform Owner query any role', async () => {
      const { id: businessId } = await createBusiness(ctx);
      const { id: adminId } = await createStaffUser(ctx, businessId, 'Admin');

      const response = await getUsersByRole(
        ctx,
        'Admin',
        await tokenForRole(ctx, 'Platform Owner'),
      );

      expect(response.status).toBe(200);
      const data = successBody<Record<string, unknown>[]>(response).data;
      expect(data.map((u) => u.id)).toEqual(expect.arrayContaining([adminId]));
    });

    it('lets a Business Owner query Admins, but not other Business Owners', async () => {
      const { id: businessId, ownerId } = await createBusiness(ctx);
      const token = await tokenForRole(
        ctx,
        'Business Owner',
        businessId,
        ownerId,
      );

      const allowed = await getUsersByRole(ctx, 'Admin', token);
      expect(allowed.status).toBe(200);

      const forbidden = await getUsersByRole(ctx, 'Business Owner', token);
      expect(forbidden.status).toBe(403);
    });

    it('lets an Admin query Standard users, but not other Admins', async () => {
      const { id: businessId } = await createBusiness(ctx);
      const admin = await createStaffUser(ctx, businessId, 'Admin');
      const token = await tokenForRole(ctx, 'Admin', businessId, admin.id);

      const allowed = await getUsersByRole(ctx, 'Standard', token);
      expect(allowed.status).toBe(200);

      const forbidden = await getUsersByRole(ctx, 'Admin', token);
      expect(forbidden.status).toBe(403);
    });

    it('returns 403 for a Standard user (not in the by-role role list at the controller level)', async () => {
      const { id: businessId } = await createBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

      const response = await getUsersByRole(
        ctx,
        'Standard',
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(403);
    });

    it("only returns users of the caller's own business", async () => {
      const { id: businessA, ownerId } = await createBusiness(ctx);
      const { id: businessB } = await createBusiness(ctx);
      const adminOfA = await createStaffUser(ctx, businessA, 'Admin');
      const adminOfB = await createStaffUser(ctx, businessB, 'Admin');

      const response = await getUsersByRole(
        ctx,
        'Admin',
        await tokenForRole(ctx, 'Business Owner', businessA, ownerId),
      );

      expect(response.status).toBe(200);
      const ids = successBody<Record<string, unknown>[]>(response).data.map(
        (u) => u.id,
      );
      expect(ids).toEqual([adminOfA.id]);
      expect(ids).not.toContain(adminOfB.id);
    });
  });

  describe(`GET ${USER_ENDPOINTS.BUSINESS_OWNERS}`, () => {
    it('lets a Platform Owner list every Business Owner on the platform', async () => {
      const { ownerId } = await createBusiness(ctx);

      const response = await getAllBusinessOwners(
        ctx,
        await tokenForRole(ctx, 'Platform Owner'),
      );

      expect(response.status).toBe(200);
      const data = successBody<Record<string, unknown>[]>(response).data;
      expect(data.map((u) => u.id)).toEqual(expect.arrayContaining([ownerId]));
    });

    it('returns 403 for a Business Owner (this endpoint is Platform Owner-only)', async () => {
      const { id: businessId, ownerId } = await createBusiness(ctx);

      const response = await getAllBusinessOwners(
        ctx,
        await tokenForRole(ctx, 'Business Owner', businessId, ownerId),
      );

      expect(response.status).toBe(403);
    });
  });
});
