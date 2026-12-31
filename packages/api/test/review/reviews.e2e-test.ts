import request from 'supertest';
import {
  BUSINESS_ENDPOINTS,
  REVIEW_ENDPOINTS,
  type BookingStatus,
} from '@pikslots/shared';
import type {
  ReviewSendAfter,
  FindBusinessReviewsResponse,
  FindPublishedReviewsResponse,
  ReviewLinkResponse,
} from '@pikslots/shared';

import { authHeader } from '../common/auth';
import { endpointFor } from '../common/endpoint-path';
import { successBody } from '../common/http-envelope';
import { waitFor } from '../common/wait-for';
import { setupBookingTestContext } from '../booking/support/booking-test-context';
import {
  createBooking,
  createOwningBusiness,
  createServiceForBusiness,
  createStaffUser,
  registerBookingPayload,
  tokenForRole,
} from '../booking/support/booking-fixtures';
import { createCustomer } from '../customer/support/customer-fixtures';
import { ReviewRequestScheduler } from '../../src/modules/review/schedulers/review.request.scheduler';

interface SentEmail {
  to: string;
  template: string;
  context: { reviewUrl: string; firstName: string; businessName: string };
}

const HOUR = 60 * 60_000;
const ONE_HOUR: ReviewSendAfter = { value: 1, unit: 'hours' };

/** A booking time `hoursAgo` hours in the past, 30 minutes long, in UTC. */
function pastSlot(hoursAgo: number) {
  const start = new Date(Date.now() - hoursAgo * HOUR);
  start.setUTCSeconds(0, 0);
  const end = new Date(start.getTime() + 30 * 60_000);
  return {
    bookingStartTime: start.toISOString(),
    bookingEndTime: end.toISOString(),
  };
}

/**
 * The whole review flow against real Postgres and Redis: settings, the review
 * email the scheduler queues, the link in it, publishing, replies and the
 * booking page list. Emails are captured by the mocked sendEmail.
 */
describe('Customer reviews', () => {
  const ctx = setupBookingTestContext();
  const server = () => ctx.app.getHttpServer();

  let businessId: string;
  let slug: string;
  let ownerToken: string;
  let customer: { id: string; email: string };
  let serviceId: string;
  let staffId: string;
  let staffToken: string;

  const reviewEmailsTo = (to: string): SentEmail[] =>
    ctx.sentEmails.mock.calls
      .map(([email]) => email as SentEmail)
      .filter(
        (email) => email.template === 'review-request' && email.to === to,
      );

  const tokenFrom = (email: SentEmail) =>
    new URL(email.context.reviewUrl).searchParams.get('token')!;

  async function completedBooking(
    hoursAgo: number,
    status: BookingStatus = 'completed',
    customerId = customer.id,
  ) {
    return createBooking(
      ctx,
      registerBookingPayload(businessId, serviceId, staffId, customerId, {
        ...pastSlot(hoursAgo),
        status,
      }),
      staffToken,
    );
  }

  function setReviewSettings(settings: {
    sendReviewEmails: boolean;
    autoPublish: boolean;
    sendAfter?: ReviewSendAfter;
  }) {
    return request(server())
      .patch(endpointFor(BUSINESS_ENDPOINTS.UPDATE_REVIEW_SETTINGS, businessId))
      .set(authHeader(ownerToken))
      .send({ sendAfter: ONE_HOUR, ...settings });
  }

  async function reviewRequestedAt(bookingId: string) {
    const row = await ctx.db
      .selectFrom('bookings')
      .select('review_requested_at')
      .where('id', '=', bookingId)
      .executeTakeFirstOrThrow();
    return row.review_requested_at;
  }

  async function businessReviews(query: Record<string, string> = {}) {
    const response = await request(server())
      .get(endpointFor(REVIEW_ENDPOINTS.FIND_BY_BUSINESS, businessId))
      .query(query)
      .set(authHeader(ownerToken))
      .expect(200);
    return successBody<FindBusinessReviewsResponse>(response).data;
  }

  async function publishedReviews() {
    const response = await request(server())
      .get(endpointFor(REVIEW_ENDPOINTS.FIND_PUBLISHED, { businessSlug: slug }))
      .expect(200);
    return successBody<FindPublishedReviewsResponse>(response).data;
  }

  const runScheduler = () =>
    ctx.app.get(ReviewRequestScheduler).queueDueReviewRequests(new Date());

  beforeAll(async () => {
    businessId = await createOwningBusiness(ctx);
    const business = await ctx.db
      .selectFrom('businesses')
      .select('slug')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    slug = business.slug;

    const owner = await createStaffUser(ctx, businessId, 'Business Owner');
    ownerToken = await tokenForRole(
      ctx,
      'Business Owner',
      businessId,
      owner.id,
    );
    const staff = await createStaffUser(ctx, businessId, 'Standard');
    staffId = staff.id;
    staffToken = await tokenForRole(ctx, 'Standard', businessId, staff.id);

    const created = await createCustomer(ctx, businessId);
    customer = { id: created.id, email: created.email! };
    serviceId = await createServiceForBusiness(ctx, businessId);
  });

  describe('settings', () => {
    it('start with review emails and auto-publish off', async () => {
      const row = await ctx.db
        .selectFrom('businesses')
        .select('review_settings')
        .where('id', '=', businessId)
        .executeTakeFirstOrThrow();
      expect(row.review_settings).toEqual({
        sendReviewEmails: false,
        sendAfter: ONE_HOUR,
        autoPublish: false,
      });
    });

    it('are saved and returned with the business', async () => {
      const response = await setReviewSettings({
        sendReviewEmails: true,
        autoPublish: false,
      }).expect(200);

      expect(
        successBody<{ reviewSettings: unknown }>(response).data.reviewSettings,
      ).toEqual({
        sendReviewEmails: true,
        sendAfter: ONE_HOUR,
        autoPublish: false,
      });
    });

    it('refuses a wait longer than 30 days, or not a whole number', async () => {
      for (const sendAfter of [
        { value: 31, unit: 'days' },
        { value: 1.5, unit: 'hours' },
        { value: 2, unit: 'weeks' },
      ])
        await setReviewSettings({
          sendReviewEmails: true,
          autoPublish: false,
          sendAfter: sendAfter as ReviewSendAfter,
        }).expect(400);
    });

    it("can't be changed by a Standard team member", async () => {
      await request(server())
        .patch(
          endpointFor(BUSINESS_ENDPOINTS.UPDATE_REVIEW_SETTINGS, businessId),
        )
        .set(authHeader(staffToken))
        .send({
          sendReviewEmails: false,
          sendAfter: ONE_HOUR,
          autoPublish: true,
        })
        .expect(403);
    });
  });

  describe('from review email to booking page', () => {
    let bookingId: string;
    let token: string;
    let reviewId: string;

    it('emails a review link an hour after a booking, once', async () => {
      ({ id: bookingId } = await completedBooking(3));
      await completedBooking(5, 'no_show'); // the visit did not happen: never asked

      expect(await runScheduler()).toBeGreaterThanOrEqual(1);
      await waitFor(() => reviewEmailsTo(customer.email).length === 1);

      const [email] = reviewEmailsTo(customer.email);
      expect(email.context.reviewUrl).toContain(`//${slug}.`);
      token = tokenFrom(email);

      const booking = await ctx.db
        .selectFrom('bookings')
        .select('review_requested_at')
        .where('id', '=', bookingId)
        .executeTakeFirstOrThrow();
      expect(booking.review_requested_at).not.toBeNull();

      // already asked: the next scan finds nothing to send
      expect(await runScheduler()).toBe(0);
    });

    it('opens the review form for the booking', async () => {
      const response = await request(server())
        .get(endpointFor(REVIEW_ENDPOINTS.FIND_LINK, { token }))
        .expect(200);

      expect(successBody<ReviewLinkResponse>(response).data).toMatchObject({
        businessSlug: slug,
        alreadyReviewed: false,
      });
    });

    it('saves the review as pending while auto-publish is off', async () => {
      const response = await request(server())
        .post(endpointFor(REVIEW_ENDPOINTS.SUBMIT, { token }))
        .send({ rating: 4, comment: 'Lovely visit' })
        .expect(201);

      expect(successBody<{ status: string }>(response).data.status).toBe(
        'pending',
      );

      const list = await businessReviews();
      expect(list.reviews).toHaveLength(1);
      reviewId = list.reviews[0].id;
      expect(list.summary).toMatchObject({ pendingCount: 1, totalCount: 1 });
      expect((await publishedReviews()).count).toBe(0);
    });

    it('refuses a second review from the same link', async () => {
      await request(server())
        .post(endpointFor(REVIEW_ENDPOINTS.SUBMIT, { token }))
        .send({ rating: 1, comment: '' })
        .expect(409);

      const link = await request(server())
        .get(endpointFor(REVIEW_ENDPOINTS.FIND_LINK, { token }))
        .expect(200);
      expect(successBody<ReviewLinkResponse>(link).data.alreadyReviewed).toBe(
        true,
      );
    });

    it('refuses a link that was tampered with', async () => {
      await request(server())
        .get(endpointFor(REVIEW_ENDPOINTS.FIND_LINK, { token: `${token}x` }))
        .expect(410);
    });

    it('shows the review on the booking page once published, with its reply', async () => {
      await request(server())
        .patch(endpointFor(REVIEW_ENDPOINTS.UPDATE_STATUS, { reviewId }))
        .set(authHeader(ownerToken))
        .send({ status: 'published' })
        .expect(200);
      await request(server())
        .put(endpointFor(REVIEW_ENDPOINTS.REPLY, { reviewId }))
        .set(authHeader(ownerToken))
        .send({ reply: 'Thank you!' })
        .expect(200);

      const page = await publishedReviews();
      expect(page.count).toBe(1);
      expect(page.averageRating).toBe(4);
      expect(page.reviews[0]).toMatchObject({
        rating: 4,
        comment: 'Lovely visit',
        reply: 'Thank you!',
      });
      // first name and last initial only
      expect(page.reviews[0].customerName).toMatch(/^\S+ [A-Z]\.$/);
      expect(page.reviews[0]).not.toHaveProperty('customerId');
    });

    it('takes it off the booking page when hidden', async () => {
      await request(server())
        .patch(endpointFor(REVIEW_ENDPOINTS.UPDATE_STATUS, { reviewId }))
        .set(authHeader(ownerToken))
        .send({ status: 'hidden' })
        .expect(200);

      expect((await publishedReviews()).count).toBe(0);
      expect(
        (await businessReviews({ status: 'hidden' })).reviews.map((r) => r.id),
      ).toEqual([reviewId]);
    });

    it("can't be managed by another business's Admin", async () => {
      const otherBusinessId = await createOwningBusiness(ctx);
      const admin = await createStaffUser(ctx, otherBusinessId, 'Admin');
      const adminToken = await tokenForRole(
        ctx,
        'Admin',
        otherBusinessId,
        admin.id,
      );

      await request(server())
        .patch(endpointFor(REVIEW_ENDPOINTS.UPDATE_STATUS, { reviewId }))
        .set(authHeader(adminToken))
        .send({ status: 'published' })
        .expect(403);
      await request(server())
        .get(endpointFor(REVIEW_ENDPOINTS.FIND_BY_BUSINESS, businessId))
        .set(authHeader(adminToken))
        .expect(403);
    });
  });

  describe('"Write a review" on the booking page', () => {
    it("emails a link for the customer's latest booking without a review", async () => {
      const { id } = await completedBooking(8);
      const before = reviewEmailsTo(customer.email).length;

      await request(server())
        .post(
          endpointFor(REVIEW_ENDPOINTS.REQUEST_LINK, { businessSlug: slug }),
        )
        .send({ email: customer.email.toUpperCase() })
        .expect(202);

      await waitFor(() => reviewEmailsTo(customer.email).length === before + 1);
      const link = await request(server())
        .get(
          endpointFor(REVIEW_ENDPOINTS.FIND_LINK, {
            token: tokenFrom(reviewEmailsTo(customer.email)[before]),
          }),
        )
        .expect(200);
      expect(successBody<ReviewLinkResponse>(link).data.alreadyReviewed).toBe(
        false,
      );

      const booking = await ctx.db
        .selectFrom('bookings')
        .select('review_requested_at')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      expect(booking.review_requested_at).not.toBeNull();
    });

    it('emails a link again when the customer asks later, but not moments later', async () => {
      // the booking from the test above has just been emailed
      const before = reviewEmailsTo(customer.email).length;
      const ask = () =>
        request(server())
          .post(
            endpointFor(REVIEW_ENDPOINTS.REQUEST_LINK, { businessSlug: slug }),
          )
          .send({ email: customer.email })
          .expect(202);

      await ask();
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(reviewEmailsTo(customer.email)).toHaveLength(before);

      await ctx.db
        .updateTable('bookings')
        .set({ review_requested_at: new Date(Date.now() - 11 * 60_000) })
        .where('business_id', '=', businessId)
        .where('review_requested_at', 'is not', null)
        .execute();

      await ask();
      await waitFor(() => reviewEmailsTo(customer.email).length === before + 1);
    });

    it('answers the same for an email that is not a customer', async () => {
      await request(server())
        .post(
          endpointFor(REVIEW_ENDPOINTS.REQUEST_LINK, { businessSlug: slug }),
        )
        .send({ email: 'nobody@example.com' })
        .expect(202);
    });
  });

  describe('"Request reviews"', () => {
    it('emails customers of recent bookings not asked yet, whatever their status', async () => {
      await setReviewSettings({ sendReviewEmails: false, autoPublish: true });
      await completedBooking(48, 'confirmed');
      const before = reviewEmailsTo(customer.email).length;

      await request(server())
        .post(endpointFor(REVIEW_ENDPOINTS.REQUEST, businessId))
        .set(authHeader(ownerToken))
        .expect(202);

      await waitFor(() => reviewEmailsTo(customer.email).length === before + 1);
    });

    it('can be started again once the last run has finished', async () => {
      await completedBooking(72);
      const before = reviewEmailsTo(customer.email).length;

      await request(server())
        .post(endpointFor(REVIEW_ENDPOINTS.REQUEST, businessId))
        .set(authHeader(ownerToken))
        .expect(202);

      await waitFor(() => reviewEmailsTo(customer.email).length === before + 1);
    });

    it("can't be started by a Standard team member", async () => {
      await request(server())
        .post(endpointFor(REVIEW_ENDPOINTS.REQUEST, businessId))
        .set(authHeader(staffToken))
        .expect(403);
    });
  });

  describe('the wait before the review email', () => {
    it("emails each booking once the business's chosen wait has passed", async () => {
      const other = await createCustomer(ctx, businessId);
      await setReviewSettings({
        sendReviewEmails: true,
        autoPublish: false,
        sendAfter: { value: 2, unit: 'hours' },
      }).expect(200);

      // 30-minute bookings: one ended 1¾ hours ago, one 3¼ hours ago
      const { id: early } = await completedBooking(2.25, 'completed', other.id);
      const { id: due } = await completedBooking(3.75, 'completed', other.id);

      expect(await runScheduler()).toBe(1);
      await waitFor(async () => (await reviewRequestedAt(due)) !== null);
      expect(await reviewRequestedAt(early)).toBeNull();

      // a shorter wait makes the other booking due too
      await setReviewSettings({
        sendReviewEmails: true,
        autoPublish: false,
        sendAfter: { value: 60, unit: 'minutes' },
      }).expect(200);
      expect(await runScheduler()).toBe(1);
      await waitFor(async () => (await reviewRequestedAt(early)) !== null);
      await waitFor(() => reviewEmailsTo(other.email!).length === 2);
    });
  });
});
