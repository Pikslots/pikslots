import request from 'supertest';
import {
  CUSTOMER_ENDPOINTS,
  SERVICE_ENDPOINTS,
  USER_ENDPOINTS,
} from '@pikslots/shared';

import { authHeader } from '../common/auth';
import { unique } from '../common/unique-id';
import { createService as createServiceViaServiceSuite } from '../service/support/service.fixtures';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createOwningBusiness,
  createStaffUser,
  createCustomerForBusiness,
  createServiceForBusiness,
  registerBookingPayload,
  createBooking,
  tokenForRole,
} from './support/booking-fixtures';
import type { BookingTestContext } from './support/booking-test-context';

const DAY = 24 * 60 * 60 * 1000;

/** A 30-minute slot `days` from now, on the hour. */
function slotInDays(days: number) {
  const start = new Date(Date.now() + days * DAY);
  start.setUTCHours(10, 0, 0, 0);
  return {
    bookingStartTime: start.toISOString(),
    bookingEndTime: new Date(start.getTime() + 30 * 60 * 1000).toISOString(),
  };
}

interface Setup {
  businessId: string;
  ownerToken: string;
  staffId: string;
  customerId: string;
  serviceId: string;
}

async function setup(ctx: BookingTestContext): Promise<Setup> {
  const businessId = await createOwningBusiness(ctx);
  const owner = await createStaffUser(ctx, businessId, 'Business Owner');
  const { id: staffId } = await createStaffUser(ctx, businessId, 'Standard');
  const customerId = await createCustomerForBusiness(ctx, businessId);
  const serviceId = await createServiceForBusiness(ctx, businessId);
  const ownerToken = await tokenForRole(
    ctx,
    'Business Owner',
    businessId,
    owner.id,
  );
  return { businessId, ownerToken, staffId, customerId, serviceId };
}

/** Books the staff member, at a time `days` from now (negative for the past). */
async function book(
  ctx: BookingTestContext,
  s: Setup,
  days: number,
  status?: 'cancelled',
) {
  return createBooking(
    ctx,
    registerBookingPayload(s.businessId, s.serviceId, s.staffId, s.customerId, {
      ...slotInDays(days),
      ...(status ? { status } : {}),
    }),
    await tokenForRole(ctx, 'Standard', s.businessId, s.staffId),
  );
}

function del(ctx: BookingTestContext, url: string, token: string) {
  return request(ctx.app.getHttpServer()).delete(url).set(authHeader(token));
}

describe('Deleting what still has upcoming bookings', () => {
  const ctx = setupBookingTestContext();

  describe(`DELETE ${SERVICE_ENDPOINTS.DELETE}`, () => {
    const urlFor = (id: string) =>
      SERVICE_ENDPOINTS.DELETE.replace(':serviceId', id);

    it('refuses with 409 while the service has an upcoming booking', async () => {
      const s = await setup(ctx);
      await book(ctx, s, 7);

      const response = await del(ctx, urlFor(s.serviceId), s.ownerToken);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        kind: 'has_upcoming_bookings',
        upcomingBookings: 1,
        upcomingClassSessions: 0,
      });
      const row = await ctx.db
        .selectFrom('services')
        .select('is_deleted')
        .where('id', '=', s.serviceId)
        .executeTakeFirstOrThrow();
      expect(row.is_deleted).toBe(false);
    });

    it('deletes a service whose only upcoming booking is cancelled', async () => {
      const s = await setup(ctx);
      await book(ctx, s, 7, 'cancelled');

      const response = await del(ctx, urlFor(s.serviceId), s.ownerToken);

      expect(response.status).toBe(200);
    });

    it('soft-deletes a service with past bookings, which keep pointing at it', async () => {
      const s = await setup(ctx);
      const past = await book(ctx, s, -7);

      const response = await del(ctx, urlFor(s.serviceId), s.ownerToken);

      expect(response.status).toBe(200);
      const service = await ctx.db
        .selectFrom('services')
        .select(['is_deleted', 'deleted_by'])
        .where('id', '=', s.serviceId)
        .executeTakeFirstOrThrow();
      expect(service.is_deleted).toBe(true);
      expect(service.deleted_by).not.toBeNull();
      const booking = await ctx.db
        .selectFrom('bookings')
        .select('service_id')
        .where('id', '=', past.id)
        .executeTakeFirstOrThrow();
      expect(booking.service_id).toBe(s.serviceId);
    });

    it('lets a new service take the title of a deleted one', async () => {
      const businessId = await createOwningBusiness(ctx);
      const owner = await createStaffUser(ctx, businessId, 'Business Owner');
      const token = await tokenForRole(
        ctx,
        'Business Owner',
        businessId,
        owner.id,
      );
      const title = unique('Reused title');
      const first = await createServiceViaServiceSuite(ctx, {
        businessId,
        title,
      });

      expect((await del(ctx, urlFor(first), token)).status).toBe(200);

      const second = await createServiceViaServiceSuite(ctx, {
        businessId,
        title,
      });
      expect(second).not.toBe(first);
    });

    it("removes the deleted service's team member assignments", async () => {
      const businessId = await createOwningBusiness(ctx);
      const owner = await createStaffUser(ctx, businessId, 'Business Owner');
      const { id: staffId } = await createStaffUser(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId, {
        associatedUsers: [staffId],
      });

      const response = await del(
        ctx,
        urlFor(serviceId),
        await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
      );

      expect(response.status).toBe(200);
      const rows = await ctx.db
        .selectFrom('service_user_assignments')
        .select('id')
        .where('service_id', '=', serviceId)
        .execute();
      expect(rows).toHaveLength(0);
    });
  });

  describe(`DELETE ${CUSTOMER_ENDPOINTS.DELETE}`, () => {
    const urlFor = (id: string) =>
      CUSTOMER_ENDPOINTS.DELETE.replace(':customerId', id);

    it('refuses with 409 while the customer has an upcoming booking', async () => {
      const s = await setup(ctx);
      await book(ctx, s, 7);

      const response = await del(ctx, urlFor(s.customerId), s.ownerToken);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        kind: 'has_upcoming_bookings',
        upcomingBookings: 1,
        upcomingClassSessions: 0,
      });
    });

    it('deletes a customer whose bookings are all in the past', async () => {
      const s = await setup(ctx);
      await book(ctx, s, -7);

      const response = await del(ctx, urlFor(s.customerId), s.ownerToken);

      expect(response.status).toBe(200);
    });
  });

  describe(`DELETE ${USER_ENDPOINTS.DELETE_USER}`, () => {
    const urlFor = (id: string) =>
      USER_ENDPOINTS.DELETE_USER.replace(':userId', id);

    it('refuses with 409 while the team member has an upcoming booking', async () => {
      const s = await setup(ctx);
      await book(ctx, s, 7);

      const response = await del(ctx, urlFor(s.staffId), s.ownerToken);

      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({
        kind: 'has_upcoming_bookings',
        upcomingBookings: 1,
        upcomingClassSessions: 0,
      });
      const row = await ctx.db
        .selectFrom('users')
        .select('is_deleted')
        .where('id', '=', s.staffId)
        .executeTakeFirstOrThrow();
      expect(row.is_deleted).toBe(false);
    });

    it('deletes a team member whose bookings are all in the past', async () => {
      const s = await setup(ctx);
      await book(ctx, s, -7);

      const response = await del(ctx, urlFor(s.staffId), s.ownerToken);

      expect(response.status).toBe(200);
    });
  });
});
