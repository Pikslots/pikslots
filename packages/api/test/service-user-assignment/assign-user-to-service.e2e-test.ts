import { SERVICE_USER_ASSIGNMENT_ENDPOINTS } from '@pikslots/shared';

import { successBody, errorBody } from '../common/http-envelope';
import { setupServiceUserAssignmentTestContext } from './support/service-user-assignment-test-context';
import {
  createBusiness,
  createStaffUser,
  registerService,
  assignUserToService,
  createAssignment,
  removeUserFromService,
  tokenForRole,
} from './support/service-user-assignment-fixtures';

describe(`POST ${SERVICE_USER_ASSIGNMENT_ENDPOINTS.ASSIGN_USER}`, () => {
  const ctx = setupServiceUserAssignmentTestContext();

  it('creates a real row in Postgres and echoes it back', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

    const response = await assignUserToService(
      ctx,
      { serviceId, userId, businessId },
      await tokenForRole(ctx, 'Admin', businessId),
    );

    expect(response.status).toBe(201);
    const data = successBody<Record<string, unknown>>(response).data;
    expect(data.serviceId).toBe(serviceId);
    expect(data.userId).toBe(userId);
    expect(data.businessId).toBe(businessId);
    expect(data.id).toBeTruthy();

    const row = await ctx.db
      .selectFrom('service_user_assignments')
      .selectAll()
      .where('id', '=', data.id as string)
      .executeTakeFirstOrThrow();
    expect(row.service_id).toBe(serviceId);
    expect(row.user_id).toBe(userId);
    expect(row.is_deleted).toBe(false);
  });

  it('returns 409 when the user is already actively assigned to the service', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Admin', businessId);

    await createAssignment(ctx, { serviceId, userId, businessId }, token);

    const response = await assignUserToService(
      ctx,
      { serviceId, userId, businessId },
      token,
    );

    expect(response.status).toBe(409);
    expect(errorBody(response).statusCode).toBe(409);
  });

  it('allows re-assigning a user after their previous assignment was removed', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const token = await tokenForRole(ctx, 'Admin', businessId);

    await createAssignment(ctx, { serviceId, userId, businessId }, token);
    await removeUserFromService(ctx, serviceId, userId, token).then((res) =>
      expect(res.status).toBe(200),
    );

    // The unique index on (service_id, user_id) is partial — WHERE
    // is_deleted = false — so re-assigning after a soft-deleted removal
    // should succeed rather than false-positive a 409.
    const response = await assignUserToService(
      ctx,
      { serviceId, userId, businessId },
      token,
    );

    expect(response.status).toBe(201);
  });

  it('returns 400 when serviceId is an empty string', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

    const response = await assignUserToService(
      ctx,
      { serviceId: '', userId, businessId },
      await tokenForRole(ctx, 'Admin', businessId),
    );

    expect(response.status).toBe(400);
  });

  it('returns 403 for a Standard user (not in the assign-user role list)', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');

    const response = await assignUserToService(
      ctx,
      { serviceId, userId, businessId },
      await tokenForRole(ctx, 'Standard', businessId),
    );

    expect(response.status).toBe(403);
  });

  describe('tenant isolation on write', () => {
    // AssignUserToServiceUseCaseImpl resolves the target user and checks
    // ServiceUserAssignment.canAssignService against THEIR real business, then
    // requires the request's businessId and the service's business to match it.
    // A caller with no relationship to that business is refused.
    it('refuses an Admin from business A assigning a business B user to a business B service', async () => {
      const { id: businessA } = await createBusiness(ctx);
      const { id: businessB } = await createBusiness(ctx);
      const { id: serviceIdInB } = await registerService(ctx, businessB);
      const { id: userIdInB } = await createStaffUser(
        ctx,
        businessB,
        'Standard',
      );

      const response = await assignUserToService(
        ctx,
        { serviceId: serviceIdInB, userId: userIdInB, businessId: businessB },
        await tokenForRole(ctx, 'Admin', businessA), // caller belongs to A, not B
      );

      expect(response.status).toBe(401);
      expect(errorBody(response).statusCode).toBe(401);

      const rows = await ctx.db
        .selectFrom('service_user_assignments')
        .select('id')
        .where('service_id', '=', serviceIdInB)
        .where('user_id', '=', userIdInB)
        .execute();
      expect(rows).toHaveLength(0);
    });

    it("refuses a businessId that does not match the user's real business", async () => {
      const { id: businessA } = await createBusiness(ctx);
      const { id: businessB } = await createBusiness(ctx);
      const { id: serviceIdInA } = await registerService(ctx, businessA);
      const { id: userIdInA } = await createStaffUser(
        ctx,
        businessA,
        'Standard',
      );

      // the service and user both live in businessA; the payload claims businessB
      const response = await assignUserToService(
        ctx,
        {
          serviceId: serviceIdInA,
          userId: userIdInA,
          businessId: businessB,
        },
        await tokenForRole(ctx, 'Admin', businessA),
      );

      expect(response.status).toBe(401);

      const rows = await ctx.db
        .selectFrom('service_user_assignments')
        .select('id')
        .where('service_id', '=', serviceIdInA)
        .where('user_id', '=', userIdInA)
        .execute();
      expect(rows).toHaveLength(0);
    });
  });
});
