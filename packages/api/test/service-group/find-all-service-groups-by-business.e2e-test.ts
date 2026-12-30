import request from 'supertest';
import { SERVICE_GROUP_ENDPOINTS } from '@pikslots/shared';

import { authHeader } from '../common/auth';
import { successBody } from '../common/http-envelope';
import { setupServiceGroupTestContext } from './support/service-group-test-context';
import {
  createBusiness,
  registerServiceGroup,
  deleteServiceGroupPath,
  findAllByBusinessPath,
  tokenForRole,
} from './support/service-group-fixtures';

describe(`GET ${SERVICE_GROUP_ENDPOINTS.FIND_ALL_BY_BUSINESS}`, () => {
  const ctx = setupServiceGroupTestContext();

  it('returns all active groups for a business', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const groupA = await registerServiceGroup(ctx, businessId);
    const groupB = await registerServiceGroup(ctx, businessId);

    const response = await request(ctx.app.getHttpServer())
      .get(findAllByBusinessPath(businessId))
      .set(authHeader(await tokenForRole(ctx, 'Standard', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual(
      expect.arrayContaining([
        { id: groupA.id, name: groupA.name, businessId },
        { id: groupB.id, name: groupB.name, businessId },
      ]),
    );
    expect(successBody(response).data).toHaveLength(2);
  });

  it('returns an empty array for a business with no groups', async () => {
    const { id: businessId } = await createBusiness(ctx);

    const response = await request(ctx.app.getHttpServer())
      .get(findAllByBusinessPath(businessId))
      .set(authHeader(await tokenForRole(ctx, 'Standard', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual([]);
  });

  it('excludes a group after it has been deleted', async () => {
    const { id: businessId } = await createBusiness(ctx);
    const { id } = await registerServiceGroup(ctx, businessId);

    await request(ctx.app.getHttpServer())
      .delete(deleteServiceGroupPath(id))
      .set(authHeader(await tokenForRole(ctx, 'Admin', businessId)))
      .expect(200);

    const response = await request(ctx.app.getHttpServer())
      .get(findAllByBusinessPath(businessId))
      .set(authHeader(await tokenForRole(ctx, 'Standard', businessId)))
      .expect(200);

    expect(successBody(response).data).toEqual([]);
  });

  it('returns 401 with no auth token', async () => {
    const { id: businessId } = await createBusiness(ctx);

    await request(ctx.app.getHttpServer())
      .get(findAllByBusinessPath(businessId))
      .expect(401);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
    'refuses a %s listing the groups of a business that is not theirs',
    async (role) => {
      const { id: businessId } = await createBusiness(ctx);
      const { id: otherBusinessId } = await createBusiness(ctx);
      await registerServiceGroup(ctx, businessId);

      await request(ctx.app.getHttpServer())
        .get(findAllByBusinessPath(businessId))
        .set(authHeader(await tokenForRole(ctx, role, otherBusinessId)))
        .expect(401);
    },
  );

  it('lets a Platform Owner list the groups of any business', async () => {
    const { id: businessId } = await createBusiness(ctx);
    await registerServiceGroup(ctx, businessId);

    const response = await request(ctx.app.getHttpServer())
      .get(findAllByBusinessPath(businessId))
      .set(authHeader(await tokenForRole(ctx, 'Platform Owner')))
      .expect(200);

    expect(successBody<unknown[]>(response).data).toHaveLength(1);
  });
});
