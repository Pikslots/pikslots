import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Booking,
  Business,
  type BookingRemindersTime,
  type BookingStatus,
  type Customer,
  IBookingRepository,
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
import {
  BOOKING_REMINDER_JOBS,
  type BookingReminderJob,
  type BookingReminderJobName,
} from '../../../shared/queue/jobs';
import { CustomerManageBookingTokenService } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { SigningKeyService } from '../../../shared/security/signing/signing.key.service';
import { testSigningKeys } from '../../../shared/security/signing/signing.key.testing';
import { BookingReminderProcessor } from './booking.reminder.processor';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const START = '2026-06-16T14:00:00.000Z'; // 10:00 AM in New York in June

function buildBusiness(reminder: Partial<BookingRemindersTime> = {}): Business {
  const business = Business.create({
    id: 'business-1',
    ownerId: 'owner',
    slug: 'acme',
    name: 'Acme Salon',
    industry: 'salon_and_beauty',
    defaultTimeZone: 'America/New_York',
    createdBy: 'owner',
  });
  const bookingRemindersTime: BookingRemindersTime = {
    active: true,
    type: 'email',
    unit: 'hours',
    value: 24,
    ...reminder,
  };
  return business
    .updateCustomerNotifications({
      ...business.customerNotifications,
      bookingRemindersTime,
      updatedBy: 'owner',
    })
    .updateTeamNotifications({
      ...business.teamNotifications,
      bookingRemindersTime,
      updatedBy: 'owner',
    })
    .updateNotificationCustomization({
      emailSenderName: 'Acme Bookings',
      emailSignature: 'See you soon,\nAcme',
      updatedBy: 'owner',
    });
}

function buildBooking(
  overrides: { status?: BookingStatus; bookingStartTime?: string } = {},
): Booking {
  return Booking.reconstitute({
    id: 'booking-1',
    bookingId: 'BK0000001',
    bookingStartTime: START,
    bookingEndTime: '2026-06-16T14:30:00.000Z',
    businessId: 'business-1',
    serviceId: 'service-1',
    userId: 'user-eve',
    customerId: 'customer-1',
    serviceSnapshot: {
      title: 'Haircut',
      durationInMins: 30,
      cost: 2500,
      colorCode: '#F54927',
    },
    status: 'confirmed',
    notes: null,
    customFieldAnswers: [],
    createdAt: new Date('2026-06-01T00:00:00Z'),
    createdBy: 'owner',
    updatedAt: new Date('2026-06-01T00:00:00Z'),
    updatedBy: 'owner',
    deletedAt: null,
    deletedBy: null,
    isDeleted: false,
    ...overrides,
  });
}

const CUSTOMER = {
  id: 'customer-1',
  email: 'alice@example.com',
  name: { firstName: 'Alice', lastName: 'Walker' },
} as unknown as Customer;

function buildMember(overrides: Partial<User> = {}): User {
  return {
    email: 'eve@example.com',
    name: { firstName: 'Eve', lastName: 'Davis' },
    isNotifiable: true,
    wantsBookingNotification: () => true,
    ...overrides,
  } as User;
}

function buildJob(name: BookingReminderJobName): BookingReminderJob {
  return {
    name,
    data: { bookingId: 'booking-1', bookingStartTime: START },
  } as BookingReminderJob;
}

const CUSTOMER_JOB = buildJob(BOOKING_REMINDER_JOBS.CUSTOMER);
const TEAM_JOB = buildJob(BOOKING_REMINDER_JOBS.TEAM);

const INFRA_ERROR = {
  kind: 'infrastructure',
  message: 'db down',
  cause: 'db down',
  timestamp: new Date(),
} as const;

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('BookingReminderProcessor', () => {
  let processor: BookingReminderProcessor;
  let sendEmail: jest.Mock<
    Promise<unknown>,
    [SendEmailOptions<SupportedEmailTemplates>]
  >;
  let findBooking: jest.Mock;
  let findBusiness: jest.Mock;
  let findCustomer: jest.Mock;
  let findUser: jest.Mock;

  beforeEach(async () => {
    sendEmail = jest
      .fn<Promise<unknown>, [SendEmailOptions<SupportedEmailTemplates>]>()
      .mockResolvedValue(ok(undefined));
    findBooking = jest.fn().mockResolvedValue(ok(buildBooking()));
    findBusiness = jest.fn().mockResolvedValue(ok(buildBusiness()));
    findCustomer = jest.fn().mockResolvedValue(ok(CUSTOMER));
    findUser = jest.fn().mockResolvedValue(ok(buildMember()));

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        BookingReminderProcessor,
        { provide: IBookingRepository, useValue: { findById: findBooking } },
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

    processor = moduleRef.get(BookingReminderProcessor);
  });

  function sentEmail(): SendEmailOptions<SupportedEmailTemplates> {
    expect(sendEmail).toHaveBeenCalledTimes(1);
    return sendEmail.mock.calls[0][0];
  }

  describe('customer reminder', () => {
    it('emails the customer the booking, in the business time zone', async () => {
      await processor.process(CUSTOMER_JOB);

      expect(sentEmail()).toEqual({
        to: 'alice@example.com',
        subject: 'Reminder: your booking at Acme Salon — BK0000001',
        template: 'booking-reminder',
        fromName: 'Acme Bookings',
        context: {
          firstName: 'Alice',
          intro:
            'This is a reminder of your booking for Haircut at Acme Salon on June 16, 2026, 10:00 AM – 10:30 AM (EDT).',
          bookingRef: 'BK0000001',
          serviceName: 'Haircut',
          timeRange: 'June 16, 2026, 10:00 AM – 10:30 AM (EDT)',
          teamMemberName: 'Eve Davis',
          businessName: 'Acme Salon',
          customerManageBookingUrl: '',
          customerManageBookingNote: '',
          signature: 'See you soon,\nAcme',
        },
      });
    });

    it('sends nothing when the customer has no email', async () => {
      findCustomer.mockResolvedValue(ok({ ...CUSTOMER, email: null }));

      await processor.process(CUSTOMER_JOB);

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('throws when the send fails, so the job is retried', async () => {
      sendEmail.mockResolvedValue(
        err({ kind: 'email_sending_failed', message: 'smtp down' }),
      );

      await expect(processor.process(CUSTOMER_JOB)).rejects.toThrow(
        'smtp down',
      );
    });
  });

  describe('team reminder', () => {
    it('emails the assigned team member', async () => {
      await processor.process(TEAM_JOB);

      const email = sentEmail();
      expect(email.to).toBe('eve@example.com');
      expect(email.template).toBe('booking-team-notification');
      expect(email.subject).toBe('Upcoming booking — BK0000001');
      expect(email.context).toMatchObject({
        firstName: 'Eve',
        intro:
          "This is a reminder of Alice Walker's Haircut booking with you on June 16, 2026, 10:00 AM – 10:30 AM (EDT).",
        customerName: 'Alice Walker',
        previousTimeRange: '',
      });
    });

    it.each([
      [
        'turned all notifications off',
        { wantsBookingNotification: () => false },
      ],
      ['can no longer be notified', { isNotifiable: false }],
      ['has no email', { email: '' }],
    ])('sends nothing to a member who %s', async (_, member) => {
      findUser.mockResolvedValue(ok(buildMember(member as Partial<User>)));

      await processor.process(TEAM_JOB);

      expect(sendEmail).not.toHaveBeenCalled();
    });
  });

  describe.each([
    ['customer', CUSTOMER_JOB],
    ['team', TEAM_JOB],
  ])('%s reminder', (_, job) => {
    it.each([
      ['was deleted', ok(null)],
      ['was cancelled', ok(buildBooking({ status: 'cancelled' }))],
      ['is no longer confirmed', ok(buildBooking({ status: 'no_show' }))],
      [
        'was moved to another time',
        ok(buildBooking({ bookingStartTime: '2026-06-17T14:00:00.000Z' })),
      ],
    ])('sends nothing when the booking %s', async (_, found) => {
      findBooking.mockResolvedValue(found);

      await processor.process(job);

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['turned off', { active: false }],
      ['set to SMS', { type: 'sms' as const }],
    ])('sends nothing when the reminder was %s', async (_, reminder) => {
      findBusiness.mockResolvedValue(ok(buildBusiness(reminder)));

      await processor.process(job);

      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('throws when the booking cannot be loaded, so the job is retried', async () => {
      findBooking.mockResolvedValue(err(INFRA_ERROR));

      await expect(processor.process(job)).rejects.toThrow();
      expect(sendEmail).not.toHaveBeenCalled();
    });
  });
});
