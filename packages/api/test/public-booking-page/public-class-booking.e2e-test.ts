import request from 'supertest';
import { PUBLIC_BOOKING_PAGE_ENDPOINTS } from '@pikslots/shared';
import type {
  PublicBookingPageDetails,
  PublicClassSessionsResponse,
  RegisterPublicClassBookingResponse,
} from '@pikslots/shared';

import { endpointFor } from '../common/endpoint-path';
import { waitFor } from '../common/wait-for';
import { errorBody, successBody } from '../common/http-envelope';
import { setupPublicBookingPageTestContext } from './support/public-booking-page-test-context';
import {
  createBusiness,
  createTeamMember,
  insertClass,
  insertClassSession,
  insertCustomer,
} from './support/public-booking-page-fixtures';

const detailsPath = (slug: string) =>
  endpointFor(PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_BOOKING_PAGE_DETAILS, {
    businessSlug: slug,
  });

const sessionsPath = (slug: string, classId: string) =>
  endpointFor(PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_CLASS_SESSIONS, {
    businessSlug: slug,
    classId,
  });

const contact = (name: string) => ({
  firstName: name,
  lastName: 'Guest',
  email: `${name.toLowerCase()}.${Date.now()}@example.com`,
  phone: '+1 555 0100',
});

describe('Public class booking', () => {
  const ctx = setupPublicBookingPageTestContext();

  async function world() {
    const business = await createBusiness(ctx);
    const providerId = await createTeamMember(ctx, business.id);
    return { ...business, providerId };
  }

  const book = (body: object) =>
    request(ctx.app.getHttpServer())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS)
      .send(body);

  describe(`GET ${PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_BOOKING_PAGE_DETAILS}`, () => {
    it('lists only visible classes with an upcoming session in the booking window', async () => {
      const { id, slug, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId, { title: 'Yoga' });
      const hidden = await insertClass(ctx, id, ownerId, {
        isHiddenFromBookingPage: true,
      });
      await insertClass(ctx, id, ownerId); // no sessions at all
      const onlyPast = await insertClass(ctx, id, ownerId);
      const tooFar = await insertClass(ctx, id, ownerId);
      const onlyDeleted = await insertClass(ctx, id, ownerId);
      await insertClassSession(ctx, id, yoga.id, providerId);
      await insertClassSession(ctx, id, hidden.id, providerId);
      await insertClassSession(ctx, id, onlyPast.id, providerId, {
        hoursFromNow: -3,
      });
      // default scheduling window is 10 days
      await insertClassSession(ctx, id, tooFar.id, providerId, {
        hoursFromNow: 24 * 15,
      });
      await insertClassSession(ctx, id, onlyDeleted.id, providerId, {
        isDeleted: true,
      });

      const response = await request(ctx.app.getHttpServer())
        .get(detailsPath(slug))
        .expect(200);

      const { classes } = successBody<PublicBookingPageDetails>(response).data;
      expect(classes.groups).toEqual([]);
      expect(classes.classes.map((c) => c.id)).toEqual([yoga.id]);
    });
  });

  describe(`GET ${PUBLIC_BOOKING_PAGE_ENDPOINTS.GET_PUBLIC_CLASS_SESSIONS}`, () => {
    it('returns the class and its upcoming sessions with seats left, and no guests', async () => {
      const { id, slug, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const guest = await insertCustomer(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId, {
        seats: 5,
        guestCustomerIds: [guest],
      });
      await insertClassSession(ctx, id, yoga.id, providerId, {
        hoursFromNow: -2,
      });

      const response = await request(ctx.app.getHttpServer())
        .get(sessionsPath(slug, yoga.id))
        .expect(200);

      const body = successBody<PublicClassSessionsResponse>(response).data;
      expect(body.class.id).toBe(yoga.id);
      expect(body.sessions).toHaveLength(1);
      expect(body.sessions[0]).toMatchObject({
        id: session.id,
        seats: 5,
        seatsLeft: 4,
        provider: { id: providerId },
      });
      expect(JSON.stringify(body)).not.toContain(guest);
    });

    it('leaves out a cancelled session, which then cannot be booked', async () => {
      const { id, slug, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId);
      const body = {
        businessId: id,
        classSessionId: session.id,
        contact: contact('Late'),
      };
      await ctx.db
        .updateTable('class_sessions')
        .set({ label: 'Cancelled' })
        .where('id', '=', session.id)
        .execute();

      const sessions = await request(ctx.app.getHttpServer())
        .get(sessionsPath(slug, yoga.id))
        .expect(200);
      const details = await request(ctx.app.getHttpServer())
        .get(detailsPath(slug))
        .expect(200);

      expect(
        successBody<PublicClassSessionsResponse>(sessions).data.sessions,
      ).toHaveLength(0);
      expect(
        successBody<PublicBookingPageDetails>(details).data.classes.classes,
      ).toHaveLength(0);
      await book(body).expect(404);

      // the same request goes through once the session is active again
      await ctx.db
        .updateTable('class_sessions')
        .set({ label: null })
        .where('id', '=', session.id)
        .execute();
      await book(body).expect(201);
    });

    it('works for a class hidden from the booking page', async () => {
      const { id, slug, ownerId, providerId } = await world();
      const hidden = await insertClass(ctx, id, ownerId, {
        isHiddenFromBookingPage: true,
      });
      await insertClassSession(ctx, id, hidden.id, providerId);

      const response = await request(ctx.app.getHttpServer())
        .get(sessionsPath(slug, hidden.id))
        .expect(200);

      expect(
        successBody<PublicClassSessionsResponse>(response).data.sessions,
      ).toHaveLength(1);
    });

    it('returns 404 for a deleted class', async () => {
      const { id, slug, ownerId } = await world();
      const deleted = await insertClass(ctx, id, ownerId, { isDeleted: true });

      const response = await request(ctx.app.getHttpServer())
        .get(sessionsPath(slug, deleted.id))
        .expect(404);

      expect(errorBody(response).statusCode).toBe(404);
    });

    it("returns 404 for another business's class", async () => {
      const a = await world();
      const b = await world();
      const yoga = await insertClass(ctx, a.id, a.ownerId);

      await request(ctx.app.getHttpServer())
        .get(sessionsPath(b.slug, yoga.id))
        .expect(404);
    });
  });

  describe(`POST ${PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER_CLASS}`, () => {
    it('books a seat, stores the guest with their own booking reference and emails them', async () => {
      const { id, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId);
      const guest = contact('Nadia');

      const response = await book({
        businessId: id,
        classSessionId: session.id,
        contact: guest,
      }).expect(201);

      const body =
        successBody<RegisterPublicClassBookingResponse>(response).data;
      expect(body.bookingRef).toMatch(/^BK[A-Z0-9]{7}$/);
      expect(body.sessionRef).toBe(session.sessionRef);

      const rows = await ctx.db
        .selectFrom('class_session_guests')
        .innerJoin(
          'customers',
          'customers.id',
          'class_session_guests.customer_id',
        )
        .select(['class_session_guests.booking_ref', 'customers.email'])
        .where('class_session_guests.class_session_id', '=', session.id)
        .execute();
      expect(rows).toEqual([
        { booking_ref: body.bookingRef, email: guest.email },
      ]);

      // sent by the customer notification worker, after the request returns
      const sentTo = (to: string) =>
        ctx.sentEmails.mock.calls
          .map(([email]) => email as { to: string })
          .find((email) => email.to === to);
      await waitFor(() => !!sentTo(guest.email));
      expect(sentTo(guest.email)).toMatchObject({
        template: 'booking-confirmation',
        context: { isClass: true, bookingRef: body.bookingRef },
      });
    });

    it('returns 409 class_session_full when every seat is taken', async () => {
      const { id, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const taken = await insertCustomer(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId, {
        seats: 1,
        guestCustomerIds: [taken],
      });

      const response = await book({
        businessId: id,
        classSessionId: session.id,
        contact: contact('Late'),
      }).expect(409);

      expect(response.body).toMatchObject({ kind: 'class_session_full' });
    });

    it('returns 409 already_joined_class_session when the same guest books twice', async () => {
      const { id, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId);
      const guest = contact('Twice');

      await book({
        businessId: id,
        classSessionId: session.id,
        contact: guest,
      }).expect(201);
      const response = await book({
        businessId: id,
        classSessionId: session.id,
        contact: guest,
      }).expect(409);

      expect(response.body).toMatchObject({
        kind: 'already_joined_class_session',
      });
    });

    it('never gives the last seat to two parallel bookings', async () => {
      const { id, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId, {
        seats: 1,
      });

      const responses = await Promise.all(
        ['Racer1', 'Racer2', 'Racer3'].map((name) =>
          book({
            businessId: id,
            classSessionId: session.id,
            contact: contact(name),
          }),
        ),
      );

      expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      const guests = await ctx.db
        .selectFrom('class_session_guests')
        .select('customer_id')
        .where('class_session_id', '=', session.id)
        .execute();
      expect(guests).toHaveLength(1);
    });

    it('returns 404 for a session that already started', async () => {
      const { id, ownerId, providerId } = await world();
      const yoga = await insertClass(ctx, id, ownerId);
      const session = await insertClassSession(ctx, id, yoga.id, providerId, {
        hoursFromNow: -1,
      });

      await book({
        businessId: id,
        classSessionId: session.id,
        contact: contact('Past'),
      }).expect(404);
    });

    it('returns 404 when the session belongs to another business', async () => {
      const a = await world();
      const b = await world();
      const yoga = await insertClass(ctx, a.id, a.ownerId);
      const session = await insertClassSession(
        ctx,
        a.id,
        yoga.id,
        a.providerId,
      );

      await book({
        businessId: b.id,
        classSessionId: session.id,
        contact: contact('Wrong'),
      }).expect(404);
    });

    it('returns 400 for a malformed body', async () => {
      const { id } = await world();

      await book({ businessId: id, classSessionId: 'not-a-uuid' }).expect(400);
    });
  });
});
