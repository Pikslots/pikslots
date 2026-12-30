import { randomUUID } from 'node:crypto';
import { BOOKING_ENDPOINTS } from '@pikslots/shared';

import { errorBody } from '../common/http-envelope';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createOwningBusiness,
  createStaffUser,
  createCustomerForBusiness,
  createServiceForBusiness,
  registerBookingPayload,
  registerBooking,
  createBooking,
  editBookingPayload,
  editBooking,
  tokenForRole,
} from './support/booking-fixtures';

describe('bookings naming a record of another business', () => {
  const ctx = setupBookingTestContext();

  /** Business A with an Admin, and business B with records of its own. */
  async function twoBusinesses() {
    const businessId = await createOwningBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');
    const staff = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Admin', businessId, admin.id);

    const otherBusinessId = await createOwningBusiness(ctx);
    const otherStaff = await createStaffUser(ctx, otherBusinessId, 'Standard');
    const otherCustomerId = await createCustomerForBusiness(
      ctx,
      otherBusinessId,
    );
    const otherServiceId = await createServiceForBusiness(ctx, otherBusinessId);

    return {
      businessId,
      staffId: staff.id,
      customerId,
      serviceId,
      token,
      otherStaffId: otherStaff.id,
      otherCustomerId,
      otherServiceId,
    };
  }

  async function bookingCount(businessId: string): Promise<number> {
    const rows = await ctx.db
      .selectFrom('bookings')
      .select('id')
      .where('business_id', '=', businessId)
      .execute();
    return rows.length;
  }

  describe(`POST ${BOOKING_ENDPOINTS.REGISTER}`, () => {
    it('returns 404 and saves nothing for a customer of another business', async () => {
      const s = await twoBusinesses();

      const response = await registerBooking(
        ctx,
        registerBookingPayload(
          s.businessId,
          s.serviceId,
          s.staffId,
          s.otherCustomerId,
        ),
        s.token,
      );

      expect(response.status).toBe(404);
      expect(errorBody(response).message).toBe(
        'Customer not found in this business',
      );
      expect(await bookingCount(s.businessId)).toBe(0);
    });

    it('returns 404 and saves nothing for a service of another business', async () => {
      const s = await twoBusinesses();

      const response = await registerBooking(
        ctx,
        registerBookingPayload(
          s.businessId,
          s.otherServiceId,
          s.staffId,
          s.customerId,
        ),
        s.token,
      );

      expect(response.status).toBe(404);
      expect(errorBody(response).message).toBe(
        'Service not found in this business',
      );
      expect(await bookingCount(s.businessId)).toBe(0);
    });

    it('returns 404 and saves nothing for a team member of another business', async () => {
      const s = await twoBusinesses();

      const response = await registerBooking(
        ctx,
        registerBookingPayload(
          s.businessId,
          s.serviceId,
          s.otherStaffId,
          s.customerId,
        ),
        s.token,
      );

      expect(response.status).toBe(404);
      expect(errorBody(response).message).toBe(
        'Team member not found in this business',
      );
      expect(await bookingCount(s.businessId)).toBe(0);
    });

    it('answers the same way for a customer that does not exist', async () => {
      const s = await twoBusinesses();

      const response = await registerBooking(
        ctx,
        registerBookingPayload(
          s.businessId,
          s.serviceId,
          s.staffId,
          randomUUID(),
        ),
        s.token,
      );

      expect(response.status).toBe(404);
      expect(errorBody(response).message).toBe(
        'Customer not found in this business',
      );
    });
  });

  describe(`PATCH ${BOOKING_ENDPOINTS.EDIT}`, () => {
    async function existingBooking() {
      const s = await twoBusinesses();
      const created = await createBooking(
        ctx,
        registerBookingPayload(
          s.businessId,
          s.serviceId,
          s.staffId,
          s.customerId,
          {
            bookingStartTime: '2026-09-01T09:00:00.000Z',
            bookingEndTime: '2026-09-01T09:30:00.000Z',
          },
        ),
        s.token,
      );
      return { ...s, bookingId: created.id };
    }

    const sameTime = {
      bookingStartTime: '2026-09-01T09:00:00.000Z',
      bookingEndTime: '2026-09-01T09:30:00.000Z',
    };

    it('returns 404 and leaves the booking unchanged when moved to a customer of another business', async () => {
      const s = await existingBooking();

      const response = await editBooking(
        ctx,
        s.bookingId,
        editBookingPayload({
          ...sameTime,
          serviceId: s.serviceId,
          customerId: s.otherCustomerId,
          userId: s.staffId,
        }),
        s.token,
      );

      expect(response.status).toBe(404);
      const row = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', s.bookingId)
        .executeTakeFirstOrThrow();
      expect(row.customer_id).toBe(s.customerId);
    });

    it('returns 404 and leaves the booking unchanged when moved to a team member of another business', async () => {
      const s = await existingBooking();

      const response = await editBooking(
        ctx,
        s.bookingId,
        editBookingPayload({
          ...sameTime,
          serviceId: s.serviceId,
          customerId: s.customerId,
          userId: s.otherStaffId,
        }),
        s.token,
      );

      expect(response.status).toBe(404);
      const row = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', s.bookingId)
        .executeTakeFirstOrThrow();
      expect(row.user_id).toBe(s.staffId);
    });

    it('still saves an edit after the customer of the booking was deleted', async () => {
      const s = await existingBooking();
      await ctx.db
        .updateTable('customers')
        .set({ is_deleted: true })
        .where('id', '=', s.customerId)
        .execute();

      const response = await editBooking(
        ctx,
        s.bookingId,
        editBookingPayload(
          {
            ...sameTime,
            serviceId: s.serviceId,
            customerId: s.customerId,
            userId: s.staffId,
          },
          { notes: 'Bring the form' },
        ),
        s.token,
      );

      expect(response.status).toBe(200);
    });
  });
});
