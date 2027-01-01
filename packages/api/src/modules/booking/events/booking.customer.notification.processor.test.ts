import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  type Customer,
  IBusinessRepository,
  ICustomerRepository,
  IUserRepository,
  type User,
  err,
  ok,
} from '@pikslots/domain';
import {
  PikslotEmailService,
  type SendEmailOptions,
  type SupportedEmailTemplates,
} from '../../../shared/email/pikslot.email.service';
import type {
  BookingCustomerNotificationJob,
  BookingCustomerNotificationJobData,
  BookingCustomerNotificationSnapshot,
} from '../../../shared/queue/jobs';
import { CustomerManageBookingTokenService } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { SigningKeyService } from '../../../shared/security/signing/signing.key.service';
import { testSigningKeys } from '../../../shared/security/signing/signing.key.testing';
import { withCustomerManageBookingSettings } from '../../business/repository/business.test.helpers';
import { BookingCustomerNotificationProcessor } from './booking.customer.notification.processor';

// ── Fixtures ──────────────────────────────────────────────────────────────────

function buildBusiness(
  switches: Partial<Business['customerNotifications']> = {},
): Business {
  const business = Business.create({
    id: 'business-1',
    ownerId: 'owner',
    slug: 'acme',
    name: 'Acme Salon',
    industry: 'salon_and_beauty',
    defaultTimeZone: 'America/New_York',
    createdBy: 'owner',
  });
  return business
    .updateCustomerNotifications({
      ...business.customerNotifications,
      ...switches,
      updatedBy: 'owner',
    })
    .updateNotificationCustomization({
      emailSenderName: 'Acme Bookings',
      emailSignature: 'See you soon,\nAcme',
      updatedBy: 'owner',
    });
}

const CUSTOMER = {
  id: 'customer-1',
  email: 'alice@example.com',
  name: { firstName: 'Alice', lastName: 'Walker' },
} as unknown as Customer;

const TEAM: Record<string, User> = {
  'user-eve': { name: { firstName: 'Eve', lastName: 'Davis' } } as User,
  'user-sam': { name: { firstName: 'Sam', lastName: 'Lee' } } as User,
};

// 14:00–14:30 UTC is 10:00–10:30 AM in New York in June
const SNAPSHOT: BookingCustomerNotificationSnapshot = {
  bookingRef: 'BK0000001',
  bookingStartTime: '2026-06-16T14:00:00.000Z',
  bookingEndTime: '2026-06-16T14:30:00.000Z',
  serviceTitle: 'Haircut',
  price: 2500,
  userId: 'user-eve',
  customerId: 'customer-1',
  isClass: false,
};

function buildJob(
  overrides: Partial<BookingCustomerNotificationJobData> = {},
): BookingCustomerNotificationJob {
  return {
    data: {
      event: 'booking_created',
      businessId: 'business-1',
      booking: SNAPSHOT,
      ...overrides,
    },
  } as BookingCustomerNotificationJob;
}

const INFRA_ERROR = {
  kind: 'infrastructure',
  message: 'db down',
  cause: 'db down',
  timestamp: new Date(),
} as const;

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('BookingCustomerNotificationProcessor', () => {
  let processor: BookingCustomerNotificationProcessor;
  let sendEmail: jest.Mock<
    Promise<unknown>,
    [SendEmailOptions<SupportedEmailTemplates>]
  >;
  let findBusiness: jest.Mock;
  let findCustomer: jest.Mock;
  let findUser: jest.Mock;

  beforeEach(async () => {
    sendEmail = jest
      .fn<Promise<unknown>, [SendEmailOptions<SupportedEmailTemplates>]>()
      .mockResolvedValue(ok(undefined));
    findBusiness = jest.fn().mockResolvedValue(ok(buildBusiness()));
    findCustomer = jest.fn().mockResolvedValue(ok(CUSTOMER));
    findUser = jest.fn((id: string) => Promise.resolve(ok(TEAM[id] ?? null)));

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        BookingCustomerNotificationProcessor,
        { provide: IBusinessRepository, useValue: { findById: findBusiness } },
        { provide: ICustomerRepository, useValue: { findById: findCustomer } },
        { provide: IUserRepository, useValue: { findById: findUser } },
        { provide: PikslotEmailService, useValue: { sendEmail } },
        CustomerManageBookingTokenService,
        { provide: SigningKeyService, useValue: testSigningKeys() },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => 'test-manage-booking-secret',
            get: () => 'https://app.pikslots.com',
          },
        },
      ],
    }).compile();

    processor = moduleRef.get(BookingCustomerNotificationProcessor);
  });

  function sentEmail(): SendEmailOptions<SupportedEmailTemplates> {
    expect(sendEmail).toHaveBeenCalledTimes(1);
    return sendEmail.mock.calls[0][0];
  }

  describe('booking_created', () => {
    it("sends the confirmation to the customer's saved email, from the business", async () => {
      await processor.process(buildJob());

      expect(sentEmail()).toEqual({
        to: 'alice@example.com',
        subject: 'Your booking is confirmed — BK0000001',
        template: 'booking-confirmation',
        fromName: 'Acme Bookings',
        context: {
          firstName: 'Alice',
          isTeamMember: false,
          paid: '',
          isClass: false,
          guestFullName: 'Alice Walker',
          businessName: 'Acme Salon',
          serviceName: 'Haircut',
          bookingRef: 'BK0000001',
          bookingDate: 'June 16, 2026',
          time: '10:00 AM – 10:30 AM (EDT)',
          teamMemberName: 'Eve Davis',
          price: '$25.00',
          customerManageBookingUrl: '',
          customerManageBookingNote: '',
          signature: 'See you soon,\nAcme',
        },
      });
    });

    it('writes to the recipient on the job instead of the saved customer', async () => {
      await processor.process(
        buildJob({
          recipient: {
            email: 'typed@example.com',
            firstName: 'Ally',
            lastName: 'W',
          },
        }),
      );

      const email = sentEmail();
      expect(email.to).toBe('typed@example.com');
      expect(email.context).toMatchObject({
        firstName: 'Ally',
        guestFullName: 'Ally W',
      });
      expect(findCustomer).not.toHaveBeenCalled();
    });

    it('words a class confirmation as a class booking', async () => {
      await processor.process(
        buildJob({ booking: { ...SNAPSHOT, isClass: true } }),
      );

      const email = sentEmail();
      expect(email.subject).toBe('Your class booking is confirmed — BK0000001');
      expect(email.context).toMatchObject({ isClass: true });
    });

    it('falls back to the business name when no sender name is set', async () => {
      const business = buildBusiness();
      findBusiness.mockResolvedValue(
        ok(
          business.updateNotificationCustomization({
            emailSenderName: '',
            emailSignature: '',
            updatedBy: 'owner',
          }),
        ),
      );

      await processor.process(buildJob());

      expect(sentEmail().fromName).toBe('Acme Salon');
    });

    it("writes times on the 24-hour clock when that is the business's time format", async () => {
      const business = buildBusiness();
      jest.spyOn(business, 'bookingCustomization', 'get').mockReturnValue({
        ...business.bookingCustomization,
        timeFormat: '24 hours',
      });
      findBusiness.mockResolvedValue(ok(business));

      await processor.process(
        buildJob({
          booking: {
            ...SNAPSHOT,
            bookingStartTime: '2026-06-16T19:00:00.000Z',
            bookingEndTime: '2026-06-16T19:30:00.000Z',
          },
        }),
      );

      expect(sentEmail().context).toMatchObject({
        time: '15:00 – 15:30 (EDT)',
      });
    });

    it('writes what was paid online as money', async () => {
      await processor.process(
        buildJob({
          payment: {
            amount: '12.50',
            currency: 'USD',
            kind: 'deposit',
            status: 'paid',
          },
        }),
      );

      expect(sentEmail().context).toMatchObject({
        paid: 'Deposit paid: $12.50',
      });
    });

    it('leaves the team member empty when the booking is unassigned', async () => {
      await processor.process(
        buildJob({ booking: { ...SNAPSHOT, userId: null } }),
      );

      expect(sentEmail().context).toMatchObject({ teamMemberName: '' });
    });
  });

  describe('booking_updated', () => {
    it('shows the new details with the previous time, service and team member', async () => {
      await processor.process(
        buildJob({
          event: 'booking_updated',
          booking: {
            ...SNAPSHOT,
            bookingStartTime: '2026-06-17T15:00:00.000Z',
            bookingEndTime: '2026-06-17T15:45:00.000Z',
            serviceTitle: 'Haircut & Style',
            userId: 'user-sam',
          },
          previous: SNAPSHOT,
        }),
      );

      expect(sentEmail()).toEqual({
        to: 'alice@example.com',
        subject: 'Your booking has changed — BK0000001',
        template: 'booking-customer-update',
        fromName: 'Acme Bookings',
        context: {
          firstName: 'Alice',
          intro:
            'Acme Salon has made changes to your booking. The new details are below.',
          isClass: false,
          isCancelled: false,
          bookingRef: 'BK0000001',
          serviceName: 'Haircut & Style',
          previousServiceName: 'Haircut',
          timeRange: 'June 17, 2026, 11:00 AM – 11:45 AM (EDT)',
          previousTimeRange: 'June 16, 2026, 10:00 AM – 10:30 AM (EDT)',
          teamMemberName: 'Sam Lee',
          previousTeamMemberName: 'Eve Davis',
          businessName: 'Acme Salon',
          customerManageBookingUrl: '',
          customerManageBookingNote: '',
          signature: 'See you soon,\nAcme',
        },
      });
    });

    it('says the customer did it when they rescheduled from their own link', async () => {
      await processor.process(
        buildJob({
          event: 'booking_updated',
          actor: 'customer',
          booking: {
            ...SNAPSHOT,
            bookingStartTime: '2026-06-17T15:00:00.000Z',
            bookingEndTime: '2026-06-17T15:30:00.000Z',
          },
          previous: SNAPSHOT,
        }),
      );

      const email = sentEmail();
      expect(email.subject).toBe('You rescheduled your booking — BK0000001');
      expect(email.context).toMatchObject({
        intro:
          'You rescheduled your booking at Acme Salon. The new details are below.',
      });
    });

    it('leaves out the previous values that did not change', async () => {
      await processor.process(
        buildJob({
          event: 'booking_updated',
          booking: { ...SNAPSHOT, userId: 'user-sam' },
          previous: SNAPSHOT,
        }),
      );

      expect(sentEmail().context).toMatchObject({
        previousServiceName: '',
        previousTimeRange: '',
        teamMemberName: 'Sam Lee',
        previousTeamMemberName: 'Eve Davis',
      });
    });
  });

  describe('booking_cancelled', () => {
    it('tells the customer which booking the business cancelled', async () => {
      await processor.process(buildJob({ event: 'booking_cancelled' }));

      const email = sentEmail();
      expect(email.subject).toBe('Your booking has been cancelled — BK0000001');
      expect(email.template).toBe('booking-customer-update');
      expect(email.context).toMatchObject({
        intro:
          'Acme Salon has cancelled your booking for Haircut on June 16, 2026, 10:00 AM – 10:30 AM (EDT).',
        isCancelled: true,
        timeRange: 'June 16, 2026, 10:00 AM – 10:30 AM (EDT)',
        previousTimeRange: '',
        teamMemberName: 'Eve Davis',
      });
    });
  });

  describe('booking_cancelled by the customer', () => {
    it('says the customer cancelled it', async () => {
      await processor.process(
        buildJob({ event: 'booking_cancelled', actor: 'customer' }),
      );

      const email = sentEmail();
      expect(email.subject).toBe('You cancelled your booking — BK0000001');
      expect(email.context).toMatchObject({
        intro:
          'You cancelled your booking for Haircut at Acme Salon on June 16, 2026, 10:00 AM – 10:30 AM (EDT).',
        isCancelled: true,
      });
    });
  });

  it.each([
    ['booking_updated', 'Your class booking has changed — BK0000001'],
    ['booking_cancelled', 'Your class booking has been cancelled — BK0000001'],
  ] as const)('words %s for a class guest', async (event, subject) => {
    await processor.process(
      buildJob({ event, booking: { ...SNAPSHOT, isClass: true } }),
    );

    expect(sentEmail()).toMatchObject({
      subject,
      template: 'booking-customer-update',
      context: { isClass: true },
    });
  });

  describe('customer notification switches', () => {
    it.each([
      ['booking_created', 'notifyBookingConfirmation'],
      ['booking_updated', 'notifyBookingChanges'],
      ['booking_cancelled', 'notifyBookingCancellations'],
    ] as const)('sends no %s email when %s is off', async (event, toggle) => {
      findBusiness.mockResolvedValue(ok(buildBusiness({ [toggle]: false })));

      await processor.process(buildJob({ event, previous: SNAPSHOT }));

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['booking_created', 'notifyBookingConfirmation'],
      ['booking_updated', 'notifyBookingChanges'],
      ['booking_cancelled', 'notifyBookingCancellations'],
    ] as const)(
      'still sends %s when only the other switches are off',
      async (event, toggle) => {
        findBusiness.mockResolvedValue(
          ok(
            buildBusiness({
              notifyBookingConfirmation: false,
              notifyBookingChanges: false,
              notifyBookingCancellations: false,
              [toggle]: true,
            }),
          ),
        );

        await processor.process(buildJob({ event, previous: SNAPSHOT }));

        expect(sendEmail).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe('skipping and retrying', () => {
    it('sends nothing when the customer has no email', async () => {
      findCustomer.mockResolvedValue(ok({ ...CUSTOMER, email: null }));

      await processor.process(buildJob());

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('sends nothing when the customer no longer exists', async () => {
      findCustomer.mockResolvedValue(ok(null));

      await processor.process(buildJob());

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('sends nothing when the business no longer exists', async () => {
      findBusiness.mockResolvedValue(ok(null));

      await processor.process(buildJob());

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('throws so the job is retried when the business cannot be loaded', async () => {
      findBusiness.mockResolvedValue(err(INFRA_ERROR));

      await expect(processor.process(buildJob())).rejects.toThrow();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('throws so the job is retried when the customer cannot be loaded', async () => {
      findCustomer.mockResolvedValue(err(INFRA_ERROR));

      await expect(processor.process(buildJob())).rejects.toThrow();
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('throws so the job is retried when the email fails to send', async () => {
      sendEmail.mockResolvedValue(
        err({
          kind: 'email_sending_failed',
          message: 'smtp down',
          timestamp: new Date(),
        }),
      );

      await expect(processor.process(buildJob())).rejects.toThrow('smtp down');
    });
  });

  describe('manage booking link', () => {
    const offering = (allowCancellations = true) =>
      withCustomerManageBookingSettings(buildBusiness(), {
        allowRescheduling: false,
        allowCancellations,
        cancellationPolicy: null,
      });
    const linked = { ...SNAPSHOT, bookingId: 'booking-1' };
    const contextOf = () =>
      sentEmail().context as unknown as { customerManageBookingUrl?: string };

    it('adds the link on the business host when customers can cancel', async () => {
      findBusiness.mockResolvedValue(ok(offering()));
      await processor.process(buildJob({ booking: linked }));

      expect(contextOf().customerManageBookingUrl).toMatch(
        /^https:\/\/acme\.pikslots\.com\/manage-booking\?token=.+/,
      );
    });

    it('adds it to a change email too', async () => {
      findBusiness.mockResolvedValue(ok(offering()));
      await processor.process(
        buildJob({
          event: 'booking_updated',
          booking: linked,
          previous: SNAPSHOT,
        }),
      );

      expect(contextOf().customerManageBookingUrl).toContain(
        '/manage-booking?token=',
      );
    });

    it('leaves it out when the business offers neither action', async () => {
      findBusiness.mockResolvedValue(ok(offering(false)));
      await processor.process(buildJob({ booking: linked }));

      expect(contextOf().customerManageBookingUrl).toBe('');
    });

    it('leaves it out of a cancellation email', async () => {
      findBusiness.mockResolvedValue(ok(offering()));
      await processor.process(
        buildJob({ event: 'booking_cancelled', booking: linked }),
      );

      expect(contextOf().customerManageBookingUrl).toBe('');
    });

    it('leaves it out of class bookings', async () => {
      findBusiness.mockResolvedValue(ok(offering()));
      await processor.process(
        buildJob({ booking: { ...linked, isClass: true } }),
      );

      expect(contextOf().customerManageBookingUrl).toBe('');
    });

    describe('cutoff note', () => {
      const noteOf = () =>
        (
          sentEmail().context as unknown as {
            customerManageBookingNote?: string;
          }
        ).customerManageBookingNote;

      beforeEach(() => {
        jest
          .useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] })
          .setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
        findBusiness.mockResolvedValue(
          ok(
            withCustomerManageBookingSettings(buildBusiness(), {
              allowRescheduling: true,
              allowCancellations: true,
              cancellationPolicy: { unit: 'hours', value: 24 },
            }),
          ),
        );
      });
      afterEach(() => jest.useRealTimers());

      it.each(['booking_created', 'booking_updated'] as const)(
        'gives the cutoff in the business time zone for %s',
        async (event) => {
          await processor.process(
            buildJob({ event, booking: linked, previous: SNAPSHOT }),
          );

          expect(noteOf()).toBe(
            'You can reschedule or cancel online until June 15, 2026, 10:00 AM (EDT), using the button above.',
          );
        },
      );

      it('is left out of a cancellation email', async () => {
        await processor.process(
          buildJob({ event: 'booking_cancelled', booking: linked }),
        );

        expect(noteOf()).toBe('');
      });
    });
  });
});
