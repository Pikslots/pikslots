import request from 'supertest';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';

import { errorBody } from '../common/http-envelope';
import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  insertClass,
  insertClassSession,
  registerService,
} from './support/public-booking-page-fixtures';
import { futureDateOnWeekday } from '../user/support/user-fixtures';

describe('Required contact fields and terms on public bookings', () => {
  const ctx = setupPublicBookingPageTestContext();
  const server = () => ctx.app.getHttpServer();

  let businessId: string;
  let ownerId: string;
  let userId: string;
  let serviceId: string;
  let slot = 0;
  const monday = futureDateOnWeekday(1, 1); // 1-7 days out: inside the test business's 10-day scheduling window

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
    ownerId = business.ownerId;
    userId = await createTeamMember(ctx, businessId);
    serviceId = (
      await registerService(ctx, businessId, {
        title: 'Rules Haircut',
        associatedUsers: [userId],
      })
    ).id;
  });

  async function requireTerms(requireTermsAcceptance: boolean) {
    const row = await ctx.db
      .selectFrom('businesses')
      .select('booking_label_overrides')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({
        booking_label_overrides: {
          ...row.booking_label_overrides,
          termsAndConditions: {
            ...row.booking_label_overrides.termsAndConditions,
            requireTermsAcceptance,
          },
        },
      })
      .where('id', '=', businessId)
      .execute();
  }

  function contact(overrides: Record<string, string> = {}) {
    slot += 1;
    return {
      firstName: 'Rui',
      lastName: 'Guest',
      email: `rules.${Date.now()}.${slot}@example.com`,
      phone: `+1 555 ${String(slot).padStart(4, '0')}`, // unique per call: a business can't have two customers with one phone
      ...overrides,
    };
  }

  function book(body: Record<string, unknown>) {
    slot += 1;
    const start = new Date(`${monday}T08:00:00.000Z`);
    start.setUTCHours(8 + slot);
    const end = new Date(start.getTime() + 30 * 60_000);
    return request(server())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId,
        serviceId,
        userId,
        bookingStartTime: start.toISOString(),
        bookingEndTime: end.toISOString(),
        contact: contact(),
        ...body,
      });
  }

  const countRows = async () => ({
    bookings: (
      await ctx.db
        .selectFrom('bookings')
        .select('id')
        .where('business_id', '=', businessId)
        .execute()
    ).length,
    customers: (
      await ctx.db
        .selectFrom('customers')
        .select('id')
        .where('business_id', '=', businessId)
        .execute()
    ).length,
  });

  afterEach(() => requireTerms(false));

  it('rejects a service booking without a required phone, and saves nothing', async () => {
    const before = await countRows();

    const response = await book({ contact: contact({ phone: '  ' }) }).expect(
      400,
    );

    expect(errorBody(response)).toMatchObject({
      message: 'Phone is required',
      field: 'phone',
    });
    expect(await countRows()).toEqual(before);
  });

  it('rejects a service booking without terms acceptance when it is required', async () => {
    await requireTerms(true);
    const before = await countRows();

    const response = await book({ termsAccepted: false }).expect(400);

    expect(errorBody(response)).toMatchObject({ field: 'termsAccepted' });
    expect(await countRows()).toEqual(before);
  });

  it('records when the terms were accepted', async () => {
    await requireTerms(true);
    const email = `terms.${Date.now()}@example.com`;

    await book({ contact: contact({ email }), termsAccepted: true }).expect(
      201,
    );

    const row = await ctx.db
      .selectFrom('bookings')
      .innerJoin('customers', 'customers.id', 'bookings.customer_id')
      .select('bookings.terms_accepted_at')
      .where('customers.email', '=', email)
      .executeTakeFirstOrThrow();
    expect(row.terms_accepted_at).toBeInstanceOf(Date);
  });

  it('leaves terms_accepted_at empty when acceptance is not required', async () => {
    const email = `noterms.${Date.now()}@example.com`;

    await book({ contact: contact({ email }) }).expect(201);

    const row = await ctx.db
      .selectFrom('bookings')
      .innerJoin('customers', 'customers.id', 'bookings.customer_id')
      .select('bookings.terms_accepted_at')
      .where('customers.email', '=', email)
      .executeTakeFirstOrThrow();
    expect(row.terms_accepted_at).toBeNull();
  });

  it('applies the same rules to class bookings', async () => {
    await requireTerms(true);
    const yoga = await insertClass(ctx, businessId, ownerId);
    const session = await insertClassSession(ctx, businessId, yoga.id, userId);
    const joinClass = (body: Record<string, unknown>) =>
      request(server())
        .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS)
        .send({ businessId, classSessionId: session.id, ...body });

    const noPhone = await joinClass({
      contact: contact({ phone: '' }),
      termsAccepted: true,
    }).expect(400);
    expect(errorBody(noPhone)).toMatchObject({ field: 'phone' });

    const noTerms = await joinClass({ contact: contact() }).expect(400);
    expect(errorBody(noTerms)).toMatchObject({ field: 'termsAccepted' });

    await joinClass({ contact: contact(), termsAccepted: true }).expect(201);

    const seats = await ctx.db
      .selectFrom('class_session_guests')
      .select('terms_accepted_at')
      .where('class_session_id', '=', session.id)
      .execute();
    expect(seats).toHaveLength(1);
    expect(seats[0].terms_accepted_at).toBeInstanceOf(Date);
  });
});
