import request from 'supertest';
import { IExpirePaymentHoldUseCase } from '@pikslots/domain';
import { YooKassaService } from '../../src/shared/payment-providers/yookassa/yookassa.service';
import type { ExpirePaymentHoldUseCase } from '@pikslots/domain';
import {
  PAYMENT_PROVIDER_ENDPOINTS,
  PAYMENT_SETTINGS_ENDPOINTS,
  PAYMENT_TRANSACTION_ENDPOINTS,
  PUBLIC_BOOKING_PAGE_ENDPOINTS,
} from '@pikslots/shared';
import type {
  FindBusinessPaymentTransactionsResponse,
  PaymentProviderResponse,
  PaymentTransactionResponse,
  PaymentSettingsInput,
  GetPaymentSettingsResponse,
  PaymentProviderSetupResponse,
  PublicPaymentOptionsResponse,
  PublicPaymentStatusResponse,
  RegisterPublicBookingResponse,
} from '@pikslots/shared';

import { authHeader, tokenFor } from '../common/auth';
import { endpointFor } from '../common/endpoint-path';
import { errorBody, successBody } from '../common/http-envelope';
import { waitFor } from '../common/wait-for';
import { setupPublicBookingPageTestContext } from '../public-booking-page/support/public-booking-page-test-context';
import { EncryptionService } from '../../src/shared/security/encryption/encryption.service';
import {
  createBusiness,
  createTeamMember,
  registerService,
} from '../public-booking-page/support/public-booking-page-fixtures';
import { futureDateOnWeekday } from '../user/support/user-fixtures';
import {
  FakeYooKassaService,
  GOOD_SECRET,
} from './support/fake-yookassa-service';

const SETTINGS: PaymentSettingsInput = {
  onlinePaymentsEnabled: true,
  paymentRequirement: 'required',
  paymentAmount: 'full',
  depositType: 'percent',
  depositValue: '30',
  captureMode: 'immediate',
  pendingPaymentTimeoutMins: 15,
  receipts: {
    enabled: false,
    vatCode: 1,
    taxSystemCode: null,
    paymentSubject: 'service',
  },
};

/**
 * Online payments end to end against real Postgres and Redis, with YooKassa
 * replaced by an in-memory fake: connecting, the booking page checkout, the
 * webhook, refunds, and a hold that runs out.
 */
describe('Online payments', () => {
  const gateway = new FakeYooKassaService();
  const ctx = setupPublicBookingPageTestContext([
    // every YooKassa call goes to the in-memory fake
    { provide: YooKassaService, useValue: gateway },
  ]);
  const server = () => ctx.app.getHttpServer();

  let businessId: string;
  let slug: string;
  let ownerToken: string;
  let serviceId: string;
  let userId: string;
  let slot = 0;

  beforeAll(async () => {
    const business = await createBusiness(ctx);
    businessId = business.id;
    slug = business.slug;
    ownerToken = await tokenFor(
      ctx.sessionCacheService,
      'Business Owner',
      businessId,
      business.ownerId,
    );
    // YooKassa takes roubles only
    const row = await ctx.db
      .selectFrom('businesses')
      .select('location_details')
      .where('id', '=', businessId)
      .executeTakeFirstOrThrow();
    await ctx.db
      .updateTable('businesses')
      .set({ location_details: { ...row.location_details, currency: 'RUB' } })
      .where('id', '=', businessId)
      .execute();

    userId = await createTeamMember(ctx, businessId);
    // cost is in kopecks: 25.00 RUB
    serviceId = (
      await registerService(ctx, businessId, {
        title: 'Paid Haircut',
        associatedUsers: [userId],
      })
    ).id;
  });

  const manage = (method: 'get' | 'post' | 'put' | 'delete', path: string) =>
    request(server())[method](path).set(authHeader(ownerToken));

  // 1-7 days out: inside the test business's 10-day scheduling window,
  // which public bookings must respect.
  const monday = futureDateOnWeekday(1, 1);

  /** A new 30-minute slot each call, all on that Monday. */
  function book(
    contact: { email?: string; phone?: string } = {},
    payNow?: boolean,
  ) {
    slot += 1;
    // From 14:00 UTC, half an hour apart: inside the team member's 09:00 to
    // 17:00 in New York, summer or winter. Public bookings are refused outside it.
    const start = new Date(
      new Date(`${monday}T13:30:00.000Z`).getTime() + slot * 30 * 60_000,
    );
    const end = new Date(start.getTime() + 30 * 60_000);
    return request(server())
      .post(PUBLIC_BOOKING_PAGE_ENDPOINTS.REGISTER)
      .send({
        businessId,
        serviceId,
        userId,
        bookingStartTime: start.toISOString(),
        bookingEndTime: end.toISOString(),
        contact: {
          firstName: 'Pay',
          lastName: 'Guest',
          email: `pay.${Date.now()}.${slot}@example.com`,
          phone: `+1 555 ${String(slot).padStart(4, '0')}`, // unique per call: a business can't have two customers with one phone
          ...contact,
        },
        ...(payNow === undefined ? {} : { payNow }),
      });
  }

  const bookingRow = (bookingRef: string) =>
    ctx.db
      .selectFrom('bookings')
      .select(['id', 'payment_status', 'is_deleted'])
      .where('booking_id', '=', bookingRef)
      .executeTakeFirstOrThrow();

  type SentEmail = { template: string; to: string; context: { paid: string } };
  const confirmationsTo = (email: string): SentEmail[] =>
    (ctx.sentEmails.mock.calls as [SentEmail][])
      .map(([sent]) => sent)
      .filter(
        (sent) => sent.template === 'booking-confirmation' && sent.to === email,
      );

  function webhook(event: string, objectId: string) {
    return request(server())
      .post(endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.WEBHOOK, { providerId }))
      .send({ type: 'notification', event, object: { id: objectId } });
  }

  async function publicStatus(transactionId: string) {
    const response = await request(server())
      .get(
        endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_STATUS, {
          transactionId,
        }),
      )
      .expect(200);
    return successBody<PublicPaymentStatusResponse>(response).data;
  }

  let providerId: string;

  describe('connecting a shop', () => {
    it('refuses wrong credentials and keeps the secret out of every response', async () => {
      const refused = await manage(
        'post',
        endpointFor(PAYMENT_PROVIDER_ENDPOINTS.CONNECT_API_KEY, businessId),
      )
        .send({ shopId: '100500', secretKey: 'test_wrong' })
        .expect(400);
      expect(errorBody(refused).message).toMatch(/refused/i);

      const connected = await manage(
        'post',
        endpointFor(PAYMENT_PROVIDER_ENDPOINTS.CONNECT_API_KEY, businessId),
      )
        .send({ shopId: '100500', secretKey: GOOD_SECRET })
        .expect(201);
      const provider = successBody<PaymentProviderResponse>(connected).data;
      providerId = provider.id;
      expect(provider).toMatchObject({
        mode: 'api_key',
        status: 'connected',
        accountId: '100500',
        secretHint: `•••• ${GOOD_SECRET.slice(-4)}`,
      });
      expect(JSON.stringify(connected.body)).not.toContain(GOOD_SECRET);

      const row = await ctx.db
        .selectFrom('payment_providers')
        .selectAll()
        .where('id', '=', providerId)
        .executeTakeFirstOrThrow();
      expect(JSON.stringify(row)).not.toContain(GOOD_SECRET);
      // the secrets are one encrypted string inside `details`
      expect(row.details).toEqual({
        v: 1,
        config: { webhookIds: [] },
        secrets: expect.stringMatching(/^v1\./) as unknown,
      });
      expect(
        JSON.parse(
          ctx.app.get(EncryptionService).decrypt(row.details.secrets as string),
        ),
      ).toEqual({ mode: 'api_key', secretKey: GOOD_SECRET });

      await manage(
        'post',
        endpointFor(PAYMENT_PROVIDER_ENDPOINTS.CONNECT_API_KEY, businessId),
      )
        .send({ shopId: '100500', secretKey: GOOD_SECRET })
        .expect(409);
    });

    it('keeps other businesses and roles out', async () => {
      const other = await createBusiness(ctx);
      const outsider = await tokenFor(
        ctx.sessionCacheService,
        'Business Owner',
        other.id,
        other.ownerId,
      );
      await request(server())
        .get(endpointFor(PAYMENT_PROVIDER_ENDPOINTS.GET_SETUP, businessId))
        .set(authHeader(outsider))
        .expect(403);

      const staff = await tokenFor(
        ctx.sessionCacheService,
        'Standard',
        businessId,
      );
      await request(server())
        .get(endpointFor(PAYMENT_PROVIDER_ENDPOINTS.GET_SETUP, businessId))
        .set(authHeader(staff))
        .expect(403);
    });

    it('turns payments on and the booking page sees it', async () => {
      await manage(
        'put',
        endpointFor(PAYMENT_SETTINGS_ENDPOINTS.UPDATE_SETTINGS, businessId),
      )
        .send(SETTINGS)
        .expect(200);

      const setup = successBody<PaymentProviderSetupResponse>(
        await manage(
          'get',
          endpointFor(PAYMENT_PROVIDER_ENDPOINTS.GET_SETUP, businessId),
        ).expect(200),
      ).data;
      expect(setup.webhookUrl).toContain(`/webhooks/yookassa/${providerId}`);
      expect(setup.provider?.name).toBe('yookassa');

      const saved = successBody<GetPaymentSettingsResponse>(
        await manage(
          'get',
          endpointFor(PAYMENT_SETTINGS_ENDPOINTS.GET_SETTINGS, businessId),
        ).expect(200),
      ).data;
      expect(saved.settings.paymentRequirement).toBe('required');
      expect(saved.currency).toBe('RUB');

      const options = successBody<PublicPaymentOptionsResponse>(
        await request(server())
          .get(
            endpointFor(PAYMENT_SETTINGS_ENDPOINTS.PUBLIC_OPTIONS, {
              businessSlug: slug,
            }),
          )
          .expect(200),
      ).data;
      expect(options).toMatchObject({ enabled: true, requirement: 'required' });
    });

    it('refuses a hold longer than the payment form lives', async () => {
      await manage(
        'put',
        endpointFor(PAYMENT_SETTINGS_ENDPOINTS.UPDATE_SETTINGS, businessId),
      )
        .send({ ...SETTINGS, pendingPaymentTimeoutMins: 61 })
        .expect(400);
    });
  });

  describe('a required payment', () => {
    let transactionId: string;
    let bookingRef: string;
    let email: string;

    it('holds the slot and holds back the confirmation until paid', async () => {
      email = `paid.${Date.now()}@example.com`;
      const response = await book({ email }).expect(201);
      const body = successBody<RegisterPublicBookingResponse>(response).data;
      expect(body.payment).toMatchObject({
        amount: '25.00',
        currency: 'RUB',
        kind: 'full',
      });
      expect(body.payment!.confirmationToken).toMatch(/^ct-/);
      transactionId = body.payment!.transactionId;
      bookingRef = body.bookingId;

      expect((await bookingRow(bookingRef)).payment_status).toBe('pending');
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(confirmationsTo(email)).toHaveLength(0);

      // the amount is ours, never the client's
      const remote = gateway.forPayment(transactionId)!;
      expect(remote.request.amount).toEqual({
        value: '25.00',
        currency: 'RUB',
      });
      expect(remote.request.metadata).toMatchObject({
        businessId,
        transactionId,
      });
    });

    it('confirms the booking when YooKassa says it is paid', async () => {
      const remote = gateway.forPayment(transactionId)!;
      gateway.pay(remote.id);
      await webhook('payment.succeeded', remote.id).expect(200);

      await waitFor(
        async () => (await bookingRow(bookingRef)).payment_status === 'paid',
      );
      await waitFor(() => confirmationsTo(email).length === 1);
      const [sent] = confirmationsTo(email);
      expect(sent.context.paid).toContain('25.00');

      expect(await publicStatus(transactionId)).toMatchObject({
        status: 'succeeded',
        bookingPaymentStatus: 'paid',
        released: false,
      });

      // a repeated webhook changes nothing and sends nothing again
      await webhook('payment.succeeded', remote.id).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(confirmationsTo(email)).toHaveLength(1);
    });

    it('ignores webhooks for payments it does not know', async () => {
      await webhook('payment.succeeded', 'someone-elses-payment').expect(200);
      await request(server())
        .post(
          endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.WEBHOOK, { providerId }),
        )
        .send({ nonsense: true })
        .expect(200);
    });

    it('refunds in part, then the rest', async () => {
      const partial = await manage(
        'post',
        endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.REFUND, { transactionId }),
      )
        .send({ amount: '10.00', reason: 'Shorter appointment' })
        .expect(201);
      expect(
        successBody<PaymentTransactionResponse>(partial).data,
      ).toMatchObject({
        refundedAmount: '10.00',
        refundableAmount: '15.00',
        bookingPaymentStatus: 'partially_refunded',
      });

      await manage(
        'post',
        endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.REFUND, { transactionId }),
      )
        .send({ amount: '15.01', reason: 'Too much' })
        .expect(400);

      const rest = await manage(
        'post',
        endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.REFUND, { transactionId }),
      )
        .send({ reason: 'Cancelled' })
        .expect(201);
      const refunded = successBody<PaymentTransactionResponse>(rest).data;
      expect(refunded.bookingPaymentStatus).toBe('refunded');
      expect(refunded.refunds).toHaveLength(2);
      expect((await bookingRow(bookingRef)).payment_status).toBe('refunded');
    });

    it('lists it in the transactions', async () => {
      const page = successBody<FindBusinessPaymentTransactionsResponse>(
        await manage(
          'get',
          endpointFor(
            PAYMENT_TRANSACTION_ENDPOINTS.FIND_BY_BUSINESS,
            businessId,
          ),
        )
          .query({ status: 'succeeded' })
          .expect(200),
      ).data;
      const listed = page.transactions.find(
        (transaction) => transaction.id === transactionId,
      );
      expect(listed?.refunds).toHaveLength(2);
      expect(JSON.stringify(page)).not.toContain('ct-');
    });
  });

  describe('a hold that runs out', () => {
    let transactionId: string;
    let bookingRef: string;

    async function expireHold() {
      await ctx.db
        .updateTable('payment_transactions')
        .set({ hold_expires_at: new Date(Date.now() - 60_000) })
        .where('id', '=', transactionId)
        .execute();
      const expire = ctx.app.get<ExpirePaymentHoldUseCase>(
        IExpirePaymentHoldUseCase,
      );
      const result = await expire.execute({ transactionId });
      expect(result.ok).toBe(true);
    }

    it('releases the slot when nobody paid', async () => {
      const body = successBody<RegisterPublicBookingResponse>(
        await book().expect(201),
      ).data;
      transactionId = body.payment!.transactionId;
      bookingRef = body.bookingId;

      await expireHold();
      const row = await bookingRow(bookingRef);
      expect(row).toMatchObject({ is_deleted: true, payment_status: 'failed' });
      expect(await publicStatus(transactionId)).toMatchObject({
        status: 'canceled',
        released: true,
      });

      await request(server())
        .post(
          endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_RETRY, {
            transactionId,
          }),
        )
        .expect(409);
    });

    it('refunds a payment that arrives after the slot was released', async () => {
      const remote = gateway.forPayment(transactionId)!;
      gateway.pay(remote.id);
      await webhook('payment.succeeded', remote.id).expect(200);

      await waitFor(() => gateway.refundsOf(remote.id).length === 1);
      expect(gateway.refundsOf(remote.id)[0].amount).toBe('25.00');
      expect((await bookingRow(bookingRef)).is_deleted).toBe(true);
    });

    it('keeps the slot when the customer paid at the last moment', async () => {
      const body = successBody<RegisterPublicBookingResponse>(
        await book().expect(201),
      ).data;
      transactionId = body.payment!.transactionId;
      gateway.pay(gateway.forPayment(transactionId)!.id);

      await expireHold();
      expect(await bookingRow(body.bookingId)).toMatchObject({
        is_deleted: false,
        payment_status: 'paid',
      });
    });
  });

  describe('a retry', () => {
    it('replaces the payment form without making a second booking', async () => {
      const body = successBody<RegisterPublicBookingResponse>(
        await book().expect(201),
      ).data;
      const first = body.payment!.transactionId;

      const retried = successBody<{
        transactionId: string;
        confirmationToken: string;
      }>(
        await request(server())
          .post(
            endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_RETRY, {
              transactionId: first,
            }),
          )
          .expect(201),
      ).data;
      expect(retried.transactionId).not.toBe(first);
      expect((await bookingRow(body.bookingId)).is_deleted).toBe(false);

      // only the newest payment can be retried
      await request(server())
        .post(
          endpointFor(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_RETRY, {
            transactionId: first,
          }),
        )
        .expect(409);
    });
  });

  describe('when the payment cannot start', () => {
    it('releases a required booking so the slot is free again', async () => {
      gateway.failNextCreate = {
        kind: 'payment_provider_rejected',
        code: 'invalid_request',
        message: 'Shop is blocked',
        timestamp: new Date(),
      };
      const response = await book().expect(502);
      expect(errorBody(response).message).not.toContain('Shop is blocked');

      const rows = await ctx.db
        .selectFrom('bookings')
        .select(['is_deleted', 'payment_status'])
        .where('business_id', '=', businessId)
        .where('payment_status', '=', 'failed')
        .execute();
      expect(rows.length).toBeGreaterThan(0);
    });
  });

  describe('an optional payment', () => {
    beforeAll(async () => {
      await manage(
        'put',
        endpointFor(PAYMENT_SETTINGS_ENDPOINTS.UPDATE_SETTINGS, businessId),
      )
        .send({
          ...SETTINGS,
          paymentRequirement: 'optional',
          paymentAmount: 'deposit',
          receipts: { ...SETTINGS.receipts, enabled: true },
        })
        .expect(200);
    });

    it('confirms at once when the customer pays later', async () => {
      const email = `later.${Date.now()}@example.com`;
      const body = successBody<RegisterPublicBookingResponse>(
        await book({ email }, false).expect(201),
      ).data;
      expect(body.payment).toBeNull();
      expect((await bookingRow(body.bookingId)).payment_status).toBeNull();
      await waitFor(() => confirmationsTo(email).length === 1);
    });

    it('takes a 30% deposit when the customer pays now', async () => {
      const body = successBody<RegisterPublicBookingResponse>(
        await book({}, true).expect(201),
      ).data;
      expect(body.payment).toMatchObject({ amount: '7.50', kind: 'deposit' });
      const remote = gateway.forPayment(body.payment!.transactionId)!;
      expect(remote.request.receipt).not.toBeNull();
    });

    it('needs an email or a phone for the receipt', async () => {
      // the default booking setup requires a phone, which would reject the booking before the receipt is checked
      const row = await ctx.db
        .selectFrom('businesses')
        .select('booking_contact_fields')
        .where('id', '=', businessId)
        .executeTakeFirstOrThrow();
      const setContactFields = (fields: typeof row.booking_contact_fields) =>
        ctx.db
          .updateTable('businesses')
          .set({ booking_contact_fields: fields })
          .where('id', '=', businessId)
          .execute();
      await setContactFields({
        ...row.booking_contact_fields,
        email: { enabled: true, required: false },
        phone: { enabled: true, required: false },
      });
      try {
        const response = await book(
          { email: undefined, phone: undefined },
          true,
        ).expect(400); // left out, so the request's own validation passes
        expect(errorBody(response).message).toContain('payment receipt');
      } finally {
        await setContactFields(row.booking_contact_fields);
      }
    });
  });

  describe('disconnecting', () => {
    it('turns payments off for the booking page', async () => {
      await manage(
        'delete',
        endpointFor(PAYMENT_PROVIDER_ENDPOINTS.DISCONNECT, businessId),
      ).expect(200);

      const options = successBody<PublicPaymentOptionsResponse>(
        await request(server())
          .get(
            endpointFor(PAYMENT_SETTINGS_ENDPOINTS.PUBLIC_OPTIONS, {
              businessSlug: slug,
            }),
          )
          .expect(200),
      ).data;
      expect(options.enabled).toBe(false);

      const body = successBody<RegisterPublicBookingResponse>(
        await book().expect(201),
      ).data;
      expect(body.payment).toBeNull();

      const row = await ctx.db
        .selectFrom('payment_providers')
        .select(['status', 'details'])
        .where('id', '=', providerId)
        .executeTakeFirstOrThrow();
      expect(row).toEqual({
        status: 'disconnected',
        details: { v: 1, config: { webhookIds: [] }, secrets: null },
      });
    });
  });
});
