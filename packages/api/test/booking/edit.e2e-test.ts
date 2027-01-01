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
  editBookingPayload,
  editBooking,
  tokenForRole,
} from './support/booking-fixtures';

describe(`PATCH ${BOOKING_ENDPOINTS.EDIT}`, () => {
  const ctx = setupBookingTestContext();

  it('updates a real row in Postgres for its own Standard user', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const otherServiceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-01T09:00:00.000Z',
        bookingEndTime: '2026-09-01T09:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);

    const payload = editBookingPayload({
      bookingStartTime: '2026-09-01T13:00:00.000Z',
      bookingEndTime: '2026-09-01T13:30:00.000Z',
      serviceId: otherServiceId,
      customerId,
      userId,
    });

    const response = await editBooking(ctx, created.id, payload, token);

    expect(response.status).toBe(200);
    expect(successBody(response).data).toEqual({ message: 'success' });

    const row = await ctx.db
      .selectFrom('bookings')
      .selectAll()
      .where('id', '=', created.id)
      .executeTakeFirstOrThrow();
    expect(row.service_id).toBe(otherServiceId);
    expect(row.booking_start_time).toEqual(
      new Date('2026-09-01T13:00:00.000Z'),
    );

    const otherService = await ctx.db
      .selectFrom('services')
      .selectAll()
      .where('id', '=', otherServiceId)
      .executeTakeFirstOrThrow();
    expect(row.service_snapshot).toEqual({
      title: otherService.title,
      durationInMins: 30, // the booking's length (13:00 to 13:30), not the service's
      cost: otherService.cost,
      colorCode: otherService.color_code,
    });
  });

  it('returns 404 and leaves the booking unchanged when moved to an unknown service', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-02T09:00:00.000Z',
        bookingEndTime: '2026-09-02T09:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);

    const response = await editBooking(
      ctx,
      created.id,
      editBookingPayload({
        bookingStartTime: registerPayload.bookingStartTime,
        bookingEndTime: registerPayload.bookingEndTime,
        serviceId: randomUUID(),
        customerId,
        userId,
      }),
      token,
    );

    expect(response.status).toBe(404);
    expect(errorBody(response).statusCode).toBe(404);

    const row = await ctx.db
      .selectFrom('bookings')
      .select('service_id')
      .where('id', '=', created.id)
      .executeTakeFirstOrThrow();
    expect(row.service_id).toBe(serviceId);
  });

  it('stores a new price in the snapshot and ignores a sent duration', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-03T09:00:00.000Z',
        bookingEndTime: '2026-09-03T09:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);
    const before = await ctx.db
      .selectFrom('bookings')
      .select('service_snapshot')
      .where('id', '=', created.id)
      .executeTakeFirstOrThrow();

    const response = await editBooking(
      ctx,
      created.id,
      {
        ...editBookingPayload({
          bookingStartTime: registerPayload.bookingStartTime,
          bookingEndTime: registerPayload.bookingEndTime,
          serviceId,
          customerId,
          userId,
        }),
        cost: 4200,
        durationInMins: 55,
      },
      token,
    );

    expect(response.status).toBe(200);

    const row = await ctx.db
      .selectFrom('bookings')
      .select('service_snapshot')
      .where('id', '=', created.id)
      .executeTakeFirstOrThrow();
    expect(row.service_snapshot).toEqual({
      ...before.service_snapshot,
      cost: 4200,
      durationInMins: 30, // follows the times (09:00 to 09:30); the sent 55 is ignored
    });
  });

  it('returns 400 for a negative price', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-04T09:00:00.000Z',
        bookingEndTime: '2026-09-04T09:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);

    const response = await editBooking(
      ctx,
      created.id,
      {
        ...editBookingPayload({
          bookingStartTime: registerPayload.bookingStartTime,
          bookingEndTime: registerPayload.bookingEndTime,
          serviceId,
          customerId,
          userId,
        }),
        cost: -1,
      },
      token,
    );

    expect(response.status).toBe(400);
    expect(errorBody(response).statusCode).toBe(400);
  });

  it.each([
    // every row has four values, or jest-each takes the fourth parameter for `done`
    [
      'ends before it starts',
      '2026-09-05T10:00:00.000Z',
      '2026-09-05T09:00:00.000Z',
      undefined,
    ],
    [
      'lasts 30 days',
      '2026-09-05T09:00:00.000Z',
      '2026-10-05T09:00:00.000Z',
      undefined,
    ],
    [
      'starts in the year 9999',
      '9999-09-05T09:00:00.000Z',
      '9999-09-05T09:30:00.000Z',
      undefined,
    ],
    [
      'has a price larger than the column holds',
      '2026-09-05T09:00:00.000Z',
      '2026-09-05T09:30:00.000Z',
      99999999999999,
    ],
  ])(
    'returns 400 and leaves the booking unchanged when it %s',
    async (_, bookingStartTime, bookingEndTime, cost) => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const token = await tokenForRole(ctx, 'Standard', businessId, userId);
      const registerPayload = registerBookingPayload(
        businessId,
        serviceId,
        userId,
        customerId,
        {
          bookingStartTime: '2026-09-05T09:00:00.000Z',
          bookingEndTime: '2026-09-05T09:30:00.000Z',
        },
      );
      const created = await createBooking(ctx, registerPayload, token);
      const before = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', created.id)
        .executeTakeFirstOrThrow();

      const response = await editBooking(
        ctx,
        created.id,
        {
          ...editBookingPayload({
            bookingStartTime,
            bookingEndTime,
            serviceId,
            customerId,
            userId,
          }),
          ...(cost !== undefined ? { cost } : {}),
        },
        token,
      );

      expect(response.status).toBe(400);
      const after = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('id', '=', created.id)
        .executeTakeFirstOrThrow();
      expect(after.booking_start_time).toEqual(before.booking_start_time);
      expect(after.booking_end_time).toEqual(before.booking_end_time);
      expect(after.service_snapshot).toEqual(before.service_snapshot);
    },
  );

  it("allows an Admin in the same business to edit another user's booking", async () => {
    const businessId = await createOwningBusiness(ctx);
    const admin = await createStaffUser(ctx, businessId, 'Admin');
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-02T09:00:00.000Z',
        bookingEndTime: '2026-09-02T09:30:00.000Z',
      },
    );
    const created = await createBooking(
      ctx,
      registerPayload,
      await tokenForRole(ctx, 'Standard', businessId, userId),
    );

    const payload = editBookingPayload({
      bookingStartTime: '2026-09-02T14:00:00.000Z',
      bookingEndTime: '2026-09-02T14:30:00.000Z',
      serviceId,
      customerId,
      userId,
    });

    const response = await editBooking(
      ctx,
      created.id,
      payload,
      await tokenForRole(ctx, 'Admin', businessId, admin.id),
    );

    expect(response.status).toBe(200);
  });

  it("returns 403 when a different Standard user tries to edit someone else's booking", async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const otherUser = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
    );
    const created = await createBooking(
      ctx,
      registerPayload,
      await tokenForRole(ctx, 'Standard', businessId, userId),
    );

    const payload = editBookingPayload({
      bookingStartTime: registerPayload.bookingStartTime,
      bookingEndTime: registerPayload.bookingEndTime,
      serviceId,
      customerId,
      userId,
    });

    const response = await editBooking(
      ctx,
      created.id,
      payload,
      await tokenForRole(ctx, 'Standard', businessId, otherUser.id),
    );

    expect(response.status).toBe(403);
    expect(errorBody(response).statusCode).toBe(403);
  });

  it('returns 409 when the new time slot overlaps another active booking in the same business', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);

    await createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, userId, customerId, {
        bookingStartTime: '2026-09-03T10:00:00.000Z',
        bookingEndTime: '2026-09-03T10:30:00.000Z',
      }),
      token,
    );
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-03T13:00:00.000Z',
        bookingEndTime: '2026-09-03T13:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);

    const payload = editBookingPayload({
      bookingStartTime: '2026-09-03T10:15:00.000Z',
      bookingEndTime: '2026-09-03T10:45:00.000Z',
      serviceId,
      customerId,
      userId,
    });

    const response = await editBooking(ctx, created.id, payload, token);

    expect(response.status).toBe(409);
    expect(errorBody(response).statusCode).toBe(409);
  });

  it('allows keeping the exact same time slot (self-exclusion from its own conflict check)', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);
    const registerPayload = registerBookingPayload(
      businessId,
      serviceId,
      userId,
      customerId,
      {
        bookingStartTime: '2026-09-04T09:00:00.000Z',
        bookingEndTime: '2026-09-04T09:30:00.000Z',
      },
    );
    const created = await createBooking(ctx, registerPayload, token);

    const payload = editBookingPayload({
      bookingStartTime: registerPayload.bookingStartTime,
      bookingEndTime: registerPayload.bookingEndTime,
      serviceId,
      customerId,
      userId,
    });

    const response = await editBooking(ctx, created.id, payload, token);

    expect(response.status).toBe(200);
  });

  it('returns 404 when editing a booking that does not exist', async () => {
    const businessId = await createOwningBusiness(ctx);
    const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
    const customerId = await createCustomerForBusiness(ctx, businessId);
    const serviceId = await createServiceForBusiness(ctx, businessId);
    const token = await tokenForRole(ctx, 'Standard', businessId, userId);

    const payload = editBookingPayload({
      bookingStartTime: '2026-09-05T09:00:00.000Z',
      bookingEndTime: '2026-09-05T09:30:00.000Z',
      serviceId,
      customerId,
      userId,
    });

    const response = await editBooking(ctx, randomUUID(), payload, token);

    expect(response.status).toBe(404);
    expect(errorBody(response).statusCode).toBe(404);
  });
});
