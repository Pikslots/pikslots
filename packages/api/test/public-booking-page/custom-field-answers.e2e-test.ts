import request from 'supertest';
import {
  CUSTOMER_ENDPOINTS,
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
} from '@pikslots/shared';
import type {
  CustomContactField,
  FindLatestBookingAnswersResponse,
} from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { endpointFor } from '../common/endpoint-path';
import { successBody } from '../common/http-envelope';
import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  insertClass,
  insertClassSession,
  registerService,
} from './support/public-booking-page-fixtures';
import { futureDateOnWeekday } from '../user/support/user-fixtures';

const FIELDS: CustomContactField[] = [
  {
    label: 'Hair type',
    enabled: true,
    required: false,
    type: 'select',
    options: ['Curly', 'Wavy'],
  },
  { label: 'I agree', enabled: true, required: true, type: 'checkbox' },
];

describe('Custom field answers on public bookings', () => {
  const ctx = setupPublicBookingPageTestContext();

  async function businessWithFields() {
    const business = await createBusiness(ctx);
    const row = await ctx.db
      .selectFrom('businesses')
      .select('booking_contact_fields')
      .where('id', '=', business.id)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({
        booking_contact_fields: {
          ...row.booking_contact_fields,
          customFields: FIELDS,
        },
      })
      .where('id', '=', business.id)
      .execute();
    return business;
  }

  const latestAnswers = async (businessId: string, customerId: string) => {
    const response = await request(ctx.app.getHttpServer())
      .get(
        endpointFor(CUSTOMER_ENDPOINTS.FIND_LATEST_BOOKING_ANSWERS, {
          customerId,
        }),
      )
      .set(
        authHeader(
          await tokenFor(ctx.sessionCacheService, 'Admin', businessId),
        ),
      )
      .expect(200);
    return successBody<FindLatestBookingAnswersResponse>(response).data;
  };

  it("keeps each booking's own answers, including a returning customer's, and serves the latest", async () => {
    const { id: businessId, ownerId } = await businessWithFields();
    const userId = await createTeamMember(ctx, businessId);
    const service = await registerService(ctx, businessId, {
      title: 'Answers Haircut',
      associatedUsers: [userId],
    });
    const email = `answers.${Date.now()}@example.com`;
    // 1-7 days out: inside the test business's 10-day scheduling window,
    // which public bookings must respect.
    const monday = futureDateOnWeekday(1, 1);

    // First visit: an appointment.
    await request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId,
        serviceId: service.id,
        userId,
        bookingStartTime: `${monday}T14:00:00.000Z`,
        bookingEndTime: `${monday}T14:30:00.000Z`,
        contact: {
          firstName: 'Rae',
          lastName: 'Guest',
          email,
          phone: '+1 555 0100',
          customFields: { 'Hair type': 'Curly', 'I agree': 'true', Other: 'x' },
        },
      })
      .expect(201);

    const booking = await ctx.db
      .selectFrom('bookings')
      .innerJoin('customers', 'customers.id', 'bookings.customer_id')
      .select([
        'bookings.custom_field_answers',
        'customers.id as customerId',
        'customers.additional_fields',
      ])
      .where('bookings.business_id', '=', businessId)
      .executeTakeFirstOrThrow();

    // Stored as a JSON array, in form order, with a copy of each field.
    expect(booking.custom_field_answers).toEqual([
      { label: 'Hair type', type: 'select', value: 'Curly' },
      { label: 'I agree', type: 'checkbox', value: 'true' },
    ]);
    expect(booking.additional_fields).toBeNull();
    expect(await latestAnswers(businessId, booking.customerId)).toEqual({
      bookingRef: expect.stringMatching(/^BK/) as string,
      title: 'Answers Haircut',
      startTime: `${monday}T14:00:00.000Z`,
      answers: booking.custom_field_answers,
    });

    // Second visit, same customer: a class seat with different answers.
    const yoga = await insertClass(ctx, businessId, ownerId);
    const session = await insertClassSession(ctx, businessId, yoga.id, userId);
    await request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS)
      .send({
        businessId,
        classSessionId: session.id,
        contact: {
          firstName: 'Rae',
          lastName: 'Guest',
          email,
          phone: '+1 555 0100',
          customFields: { 'Hair type': 'Wavy', 'I agree': 'true' },
        },
      })
      .expect(201);

    const seat = await ctx.db
      .selectFrom('class_session_guests')
      .select(['customer_id', 'custom_field_answers'])
      .where('class_session_id', '=', session.id)
      .executeTakeFirstOrThrow();
    expect(seat.customer_id).toBe(booking.customerId);
    expect(seat.custom_field_answers).toEqual([
      { label: 'Hair type', type: 'select', value: 'Wavy' },
      { label: 'I agree', type: 'checkbox', value: 'true' },
    ]);

    // The appointment still has its own answers, and the seat is now the latest.
    const first = await ctx.db
      .selectFrom('bookings')
      .select('custom_field_answers')
      .where('business_id', '=', businessId)
      .executeTakeFirstOrThrow();
    expect(first.custom_field_answers[0].value).toBe('Curly');
    const latest = await latestAnswers(businessId, booking.customerId);
    const sessionRow = await ctx.db
      .selectFrom('class_sessions')
      .select('title')
      .where('id', '=', session.id)
      .executeTakeFirstOrThrow();
    expect(latest?.title).toBe(sessionRow.title);
    expect(latest?.answers[0].value).toBe('Wavy');
  });

  it('returns null for a customer whose bookings have no answers', async () => {
    const { id: businessId, ownerId } = await createBusiness(ctx);
    const userId = await createTeamMember(ctx, businessId);
    const yoga = await insertClass(ctx, businessId, ownerId);
    const session = await insertClassSession(ctx, businessId, yoga.id, userId);
    await request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS)
      .send({
        businessId,
        classSessionId: session.id,
        contact: {
          firstName: 'Noa',
          lastName: 'Guest',
          email: `noa.${Date.now()}@example.com`,
          phone: '+1 555 0100',
        },
      })
      .expect(201);
    const seat = await ctx.db
      .selectFrom('class_session_guests')
      .select(['customer_id', 'custom_field_answers'])
      .where('class_session_id', '=', session.id)
      .executeTakeFirstOrThrow();

    expect(seat.custom_field_answers).toEqual([]);
    expect(await latestAnswers(businessId, seat.customer_id)).toBeNull();
  });
});
