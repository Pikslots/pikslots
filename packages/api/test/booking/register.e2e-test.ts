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
  tokenForRole,
} from './support/booking-fixtures';

describe(`POST ${BOOKING_ENDPOINTS.REGISTER}`, () => {
  const ctx = setupBookingTestContext();

  describe('successful creation', () => {
    it('creates a real row in Postgres when a Standard user books for themselves', async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const payload = registerBookingPayload(
        businessId,
        serviceId,
        userId,
        customerId,
      );

      const response = await registerBooking(
        ctx,
        payload,
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(201);

      const row = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirstOrThrow();

      expect(row.service_id).toBe(serviceId);
      expect(row.customer_id).toBe(customerId);
      expect(row.booking_id).toMatch(/^BK/);
    });

    it('builds the serviceSnapshot from the service and stores it as real jsonb', async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const payload = {
        ...registerBookingPayload(businessId, serviceId, userId, customerId, {
          bookingStartTime: '2026-06-16T09:00:00.000Z',
          bookingEndTime: '2026-06-16T09:45:00.000Z',
          cost: 9000,
        }),
        serviceSnapshot: {
          title: 'Made-up title',
          durationInMins: 999,
          cost: 0,
          colorCode: '#000000',
        }, // sent by an old client: ignored
      };

      await registerBooking(
        ctx,
        payload,
        await tokenForRole(ctx, 'Standard', businessId, userId),
      ).then((res) => expect(res.status).toBe(201));

      const row = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .executeTakeFirstOrThrow();
      const service = await ctx.db
        .selectFrom('services')
        .selectAll()
        .where('id', '=', serviceId)
        .executeTakeFirstOrThrow();

      expect(row.service_snapshot).toEqual({
        title: service.title,
        durationInMins: 45, // the booking's length, not the service's
        cost: 9000,
        colorCode: service.color_code,
      });
    });

    it("uses the service's price when no cost is sent", async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, userId, customerId),
        await tokenForRole(ctx, 'Standard', businessId, userId),
      ).then((res) => expect(res.status).toBe(201));

      const row = await ctx.db
        .selectFrom('bookings')
        .select('service_snapshot')
        .where('business_id', '=', businessId)
        .executeTakeFirstOrThrow();
      const service = await ctx.db
        .selectFrom('services')
        .select('cost')
        .where('id', '=', serviceId)
        .executeTakeFirstOrThrow();

      expect(row.service_snapshot.cost).toBe(service.cost);
    });
  });

  describe('impossible times and prices', () => {
    it.each([
      [
        'ends before it starts',
        '2026-06-16T10:00:00.000Z',
        '2026-06-16T09:00:00.000Z',
      ],
      ['has no length', '2026-06-16T09:00:00.000Z', '2026-06-16T09:00:00.000Z'],
      ['lasts 30 days', '2026-06-16T09:00:00.000Z', '2026-07-16T09:00:00.000Z'],
      [
        'starts in the year 9999',
        '9999-06-16T09:00:00.000Z',
        '9999-06-16T10:00:00.000Z',
      ],
    ])(
      'returns 400 and saves nothing when the booking %s',
      async (_, bookingStartTime, bookingEndTime) => {
        const businessId = await createOwningBusiness(ctx);
        const { id: userId } = await createStaffUser(
          ctx,
          businessId,
          'Standard',
        );
        const customerId = await createCustomerForBusiness(ctx, businessId);
        const serviceId = await createServiceForBusiness(ctx, businessId);

        const response = await registerBooking(
          ctx,
          registerBookingPayload(businessId, serviceId, userId, customerId, {
            bookingStartTime,
            bookingEndTime,
          }),
          await tokenForRole(ctx, 'Standard', businessId, userId),
        );

        expect(response.status).toBe(400);
        const rows = await ctx.db
          .selectFrom('bookings')
          .select('id')
          .where('business_id', '=', businessId)
          .execute();
        expect(rows).toHaveLength(0);
      },
    );

    it('returns 400 for a price larger than the column holds', async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, userId, customerId, {
          cost: 99999999999999,
        }),
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(400);
    });
  });

  describe('conflict detection', () => {
    it('returns 409 when the time slot overlaps an existing active booking in the same business', async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const token = await tokenForRole(ctx, 'Standard', businessId, userId);

      await createBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, userId, customerId, {
          bookingStartTime: '2026-07-01T10:00:00.000Z',
          bookingEndTime: '2026-07-01T11:00:00.000Z',
        }),
        token,
      );

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, userId, customerId, {
          bookingStartTime: '2026-07-01T10:15:00.000Z',
          bookingEndTime: '2026-07-01T10:45:00.000Z',
        }),
        token,
      );

      expect(response.status).toBe(409);
      expect(errorBody(response).statusCode).toBe(409);
    });

    it('allows a booking in a different business at an identical, otherwise-conflicting time', async () => {
      const businessId1 = await createOwningBusiness(ctx);
      const businessId2 = await createOwningBusiness(ctx);
      const user1 = await createStaffUser(ctx, businessId1, 'Standard');
      const user2 = await createStaffUser(ctx, businessId2, 'Standard');
      const customer1 = await createCustomerForBusiness(ctx, businessId1);
      const customer2 = await createCustomerForBusiness(ctx, businessId2);
      const service1 = await createServiceForBusiness(ctx, businessId1);
      const service2 = await createServiceForBusiness(ctx, businessId2);

      await createBooking(
        ctx,
        registerBookingPayload(businessId1, service1, user1.id, customer1, {
          bookingStartTime: '2026-07-02T09:00:00.000Z',
          bookingEndTime: '2026-07-02T09:30:00.000Z',
        }),
        await tokenForRole(ctx, 'Standard', businessId1, user1.id),
      );

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId2, service2, user2.id, customer2, {
          bookingStartTime: '2026-07-02T09:00:00.000Z',
          bookingEndTime: '2026-07-02T09:30:00.000Z',
        }),
        await tokenForRole(ctx, 'Standard', businessId2, user2.id),
      );

      expect(response.status).toBe(201);
    });
  });

  describe('authorization', () => {
    it('allows a Business Owner to book for a Standard user within their own business', async () => {
      const businessId = await createOwningBusiness(ctx);
      const owner = await createStaffUser(ctx, businessId, 'Business Owner');
      const standard = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, standard.id, customerId),
        await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
      );

      expect(response.status).toBe(201);
    });

    it('returns 403 when a Business Owner books outside their own business', async () => {
      const businessId = await createOwningBusiness(ctx);
      const otherBusinessId = await createOwningBusiness(ctx);
      const standard = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, standard.id, customerId),
        await tokenForRole(
          ctx,
          'Business Owner',
          otherBusinessId,
          randomUUID(),
        ),
      );

      expect(response.status).toBe(403);
      expect(errorBody(response).statusCode).toBe(403);
    });

    it('returns 403 when a Standard user tries to book for someone else', async () => {
      const businessId = await createOwningBusiness(ctx);
      const standard = await createStaffUser(ctx, businessId, 'Standard');
      const otherStandard = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(
          businessId,
          serviceId,
          otherStandard.id,
          customerId,
        ),
        await tokenForRole(ctx, 'Standard', businessId, standard.id),
      );

      expect(response.status).toBe(403);
      expect(errorBody(response).statusCode).toBe(403);
    });

    it('returns 403 when a Standard user books for themselves under a mismatched business context', async () => {
      const businessId = await createOwningBusiness(ctx);
      const otherBusinessId = await createOwningBusiness(ctx);
      const standard = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, standard.id, customerId),
        await tokenForRole(ctx, 'Standard', otherBusinessId, standard.id),
      );

      expect(response.status).toBe(403);
      expect(errorBody(response).statusCode).toBe(403);
    });
  });

  describe('validation', () => {
    it('returns 400 when businessId is not a valid uuid v7 (strict @IsUUID(7) on RegisterBookingDto)', async () => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const payload = {
        ...registerBookingPayload(businessId, serviceId, userId, customerId),
        // a v4 uuid, not v7 -- RegisterBookingDto.businessId is @IsUUID('7')
        businessId: randomUUID(),
      };

      const response = await registerBooking(
        ctx,
        payload,
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(400);
    });

    it.each([
      ['a start time with an offset', '2026-06-16T14:00:00+05:00'],
      ['a start time with no time zone', '2026-06-16T09:00:00'],
      ['a start day that does not exist', '2026-02-30T09:00:00.000Z'],
    ])('returns 400 for %s', async (_, bookingStartTime) => {
      const businessId = await createOwningBusiness(ctx);
      const { id: userId } = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);

      const response = await registerBooking(
        ctx,
        registerBookingPayload(businessId, serviceId, userId, customerId, {
          bookingStartTime,
        }),
        await tokenForRole(ctx, 'Standard', businessId, userId),
      );

      expect(response.status).toBe(400);
      expect(errorBody(response).message).toMatch(/bookingStartTime/);
    });
  });

  describe('known bug: persisted userId does not honor command.userId', () => {
    it('assigns the persisted booking to command.userId (the target), not the calling Business Owner', async () => {
      const businessId = await createOwningBusiness(ctx);
      const owner = await createStaffUser(ctx, businessId, 'Business Owner');
      const standard = await createStaffUser(ctx, businessId, 'Standard');
      const customerId = await createCustomerForBusiness(ctx, businessId);
      const serviceId = await createServiceForBusiness(ctx, businessId);
      const payload = registerBookingPayload(
        businessId,
        serviceId,
        standard.id, // booking is "for" the Standard user
        customerId,
      );

      const response = await registerBooking(
        ctx,
        payload,
        await tokenForRole(ctx, 'Business Owner', businessId, owner.id),
      );
      expect(response.status).toBe(201);

      const row = await ctx.db
        .selectFrom('bookings')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirstOrThrow();

      // Intended: the booking belongs to whoever it was booked FOR.
      expect(row.user_id).toBe(standard.id);
    });
  });
});
