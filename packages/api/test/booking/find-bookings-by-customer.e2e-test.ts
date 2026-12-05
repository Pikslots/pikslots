import { randomUUID } from 'node:crypto';
import { BOOKING_ENDPOINTS } from '@pikslots/shared';

import { successBody, errorBody } from '../common/http-envelope';
import { setupBookingTestContext } from './support/booking-test-context';
import {
  createOwningBusiness,
  createStaffUser,
  createCustomerForBusiness,
  createServiceForBusiness,
  registerBookingPayload,
  createBooking,
  findAllBookingsByBusinessForCustomer,
  tokenForRole,
} from './support/booking-fixtures';

describe(`GET ${BOOKING_ENDPOINTS.FIND_ALL_BY_BUSINESS_FOR_CUSTOMER}`, () => {
  const ctx = setupBookingTestContext();

  it("returns only the requested customer's active bookings", async () => {
    const businessId = await createOwningBusiness(ctx);
    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    const { id: staffId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const otherCustomerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const staffToken = await tokenForRole(ctx, 'Standard', businessId, staffId);

    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        bookingStartTime: '2026-08-01T09:00:00.000Z',
        bookingEndTime: '2026-08-01T09:30:00.000Z',
      }),
      staffToken,
    );
    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        bookingStartTime: '2026-08-03T09:00:00.000Z',
        bookingEndTime: '2026-08-03T09:30:00.000Z',
      }),
      staffToken,
    );
    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, otherCustomerId, {
        bookingStartTime: '2026-08-02T09:00:00.000Z',
        bookingEndTime: '2026-08-02T09:30:00.000Z',
      }),
      staffToken,
    );

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
    );

    expect(response.status).toBe(200);
    const data = successBody<Record<string, unknown>[]>(response).data;
    expect(data).toHaveLength(2);
    expect(data.every((b) => b.customerId === customerId)).toBe(true);
  });

  it('excludes soft-deleted bookings', async () => {
    const businessId = await createOwningBusiness(ctx);
    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    const { id: staffId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);

    const booking = await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        bookingStartTime: '2026-08-01T09:00:00.000Z',
        bookingEndTime: '2026-08-01T09:30:00.000Z',
      }),
      await tokenForRole(ctx, 'Standard', businessId, staffId),
    );

    await ctx.db
      .updateTable('bookings')
      .set({ is_deleted: true, deleted_at: new Date(), deleted_by: staffId })
      .where('id', '=', booking.id)
      .execute();

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
    );

    expect(response.status).toBe(200);
    expect(successBody(response).data).toEqual([]);
  });

  it('returns an empty array for a customer with no bookings', async () => {
    const businessId = await createOwningBusiness(ctx);
    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    const customerId = await createCustomerForBusiness(ctx, businessId);

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
    );

    expect(response.status).toBe(200);
    expect(successBody(response).data).toEqual([]);
  });

  it('allows a Standard user in the same business to view customer bookings', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: staffId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const staffToken = await tokenForRole(ctx, 'Standard', businessId, staffId);

    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        bookingStartTime: '2026-08-01T09:00:00.000Z',
        bookingEndTime: '2026-08-01T09:30:00.000Z',
      }),
      staffToken,
    );

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      staffToken,
    );

    expect(response.status).toBe(200);
    expect(successBody(response).data).toHaveLength(1);
  });

  it('returns 401 when the caller belongs to a different business', async () => {
    const businessId = await createOwningBusiness(ctx);
    const otherBusinessId = await createOwningBusiness(ctx);
    const customerId = await createCustomerForBusiness(ctx, businessId);

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      await tokenForRole(ctx, 'Admin', otherBusinessId, randomUUID()),
    );

    expect(response.status).toBe(401);
    expect(errorBody(response).statusCode).toBe(401);
  });

  it('allows a Platform Owner to view a customer bookings in any business', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: staffId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);

    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        bookingStartTime: '2026-08-01T09:00:00.000Z',
        bookingEndTime: '2026-08-01T09:30:00.000Z',
      }),
      await tokenForRole(ctx, 'Standard', businessId, staffId),
    );

    const response = await findAllBookingsByBusinessForCustomer(
      ctx,
      businessId,
      customerId,
      await tokenForRole(ctx, 'Platform Owner', null, randomUUID()),
    );

    expect(response.status).toBe(200);
    expect(successBody(response).data).toHaveLength(1);
  });

  describe('route param binding sanity check', () => {
    it('binds :businessId and :customerId to the correct positions, not swapped', async () => {
      const businessId = await createOwningBusiness(ctx);
      const owner = await createStaffUser(ctx, businessId, 'Business Owner');
      const { id: staffId } = await createStaffUser(
        ctx,
        businessId,
        'Standard',
      );
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      await createBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, staffId, customerId, {
          bookingStartTime: '2026-08-01T09:00:00.000Z',
          bookingEndTime: '2026-08-01T09:30:00.000Z',
        }),
        await tokenForRole(ctx, 'Standard', businessId, staffId),
      );

      // A swapped binding would authorize against the wrong business and
      // return 401, or succeed with an empty list (no customer matches the
      // business id).
      const response = await findAllBookingsByBusinessForCustomer(
        ctx,
        businessId,
        customerId,
        await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
      );

      expect(response.status).toBe(200);
      expect(successBody(response).data).toHaveLength(1);
    });
  });
});
