import request from 'supertest';
import { SERVICE_GROUP_ASSIGNMENT_ENDPOINTS } from '@pikslots/shared';

import { endpointForParams } from '../common/endpoint-path';
import { authHeader } from '../common/auth';
import { successBody } from '../common/http-envelope';
import { setupServiceGroupAssignmentTestContext } from './support/service-group-assignment-test-context';
import {
  createBusiness,
  registerService,
  registerServiceGroup,
  editServiceGroup,
  waitForActiveAssignmentCountByService,
  tokenForRole,
} from './support/service-group-assignment-fixtures';

describe(`GET ${SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE}`, () => {
  const ctx = setupServiceGroupAssignmentTestContext();

  it('returns the group assigned to a service at group-creation time, once the real worker processes it', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: serviceGroupId, name } = await registerServiceGroup(
      ctx,
      businessId,
      {
        associatedServices: [serviceId],
      },
    );

    // Real Redis -> real BullMQ worker -> real SyncServiceGroupServicesEventImpl,
    // asynchronously.
    await waitForActiveAssignmentCountByService(ctx, serviceId, 1);

    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointForParams(
          SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
          { serviceId },
        ),
      )
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual([{ id: serviceGroupId, name }]);
  });

  it('returns an empty array for a service with no group assignments', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);

    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointForParams(
          SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
          { serviceId },
        ),
      )
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual([]);
  });

  it('returns multiple groups when a service belongs to more than one', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const groupA = await registerServiceGroup(ctx, businessId, {
      associatedServices: [serviceId],
    });
    const groupB = await registerServiceGroup(ctx, businessId, {
      associatedServices: [serviceId],
    });

    await waitForActiveAssignmentCountByService(ctx, serviceId, 2);

    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointForParams(
          SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
          { serviceId },
        ),
      )
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual(
      expect.arrayContaining([
        { id: groupA.id, name: groupA.name },
        { id: groupB.id, name: groupB.name },
      ]),
    );
    expect(successBody(response).data).toHaveLength(2);
  });

  it('stops returning a group once it is removed via edit on the group', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);
    const { id: serviceGroupId, name } = await registerServiceGroup(
      ctx,
      businessId,
      {
        associatedServices: [serviceId],
      },
    );

    await waitForActiveAssignmentCountByService(ctx, serviceId, 1);

    // Editing the group with an empty serviceIds list drops the assignment —
    // the edit use case always re-fires the sync event so removals process.
    await editServiceGroup(ctx, serviceGroupId, businessId, {
      name,
      serviceIds: [],
    });

    await waitForActiveAssignmentCountByService(ctx, serviceId, 0);

    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointForParams(
          SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
          { serviceId },
        ),
      )
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual([]);
  });

  it('returns 401 when no auth token is provided', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id: serviceId } = await registerService(ctx, businessId);

    await request(ctx.app.getHttpServer())
      .get(
        endpointForParams(
          SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
          { serviceId },
        ),
      )
      .expect(401);
  });

  describe('business scope', () => {
    it('returns nothing for a service of another business', async () => {
      const { id: businessA } = await createBusiness(ctx);
      const { id: businessB } = await createBusiness(ctx);
      const { id: serviceIdInB } = await registerService(ctx, businessB);
      await registerServiceGroup(ctx, businessB, {
        associatedServices: [serviceIdInB],
      });
      await waitForActiveAssignmentCountByService(ctx, serviceIdInB, 1);

      // Caller is an Admin of business A, asking about a service that
      // belongs to business B.
      const response = await request(ctx.app.getHttpServer())
        .get(
          endpointForParams(
            SERVICE_GROUP_ASSIGNMENT_ENDPOINTS.FIND_GROUPS_BY_SERVICE,
            { serviceId: serviceIdInB },
          ),
        )
        .set(authHeader(await tokenForRole(ctx, 'Admin', businessA)))
        .expect(200);

      expect(successBody(response).data).toEqual([]); // reads the same as an id that does not exist
    });
  });
});
