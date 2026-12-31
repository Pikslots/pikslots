import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  IBusinessRepository,
  ICustomerRepository,
  IUserRepository,
  User,
  err,
  ok,
  type UserRole,
} from '@pikslots/domain';
import {
  PikslotEmailService,
  type SendEmailOptions,
} from '../../../shared/email/pikslot.email.service';
import type { NotificationDispatchInput } from '../../../shared/realtime/notification.dispatch.types';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import type {
  BookingTeamNotificationJob,
  BookingTeamNotificationJobData,
  BookingTeamNotificationSnapshot,
} from '../../../shared/queue/jobs';
import { BookingTeamNotificationProcessor } from './booking.team.notification.processor';

jest.mock('uuid', () => ({
  v7: () => 'mock-generated-id',
}));

// ── Fixtures ──────────────────────────────────────────────────────────────────

function buildUser(
  id: string,
  role: UserRole,
  mode: 'all' | 'focus' | 'none',
  status: 'active' | 'invited' = 'active',
): User {
  return User.create({
    id,
    username: id,
    password: 'hashed',
    businessId: 'business-1',
    name: { firstName: id, lastName: 'Test' },
    email: `${id}@acme.com`,
    role,
    status,
    bookingUrl: id,
    createdBy: 'system',
  }).updateNotificationPreferences({
    notificationPreferences: {
      notificationMode: mode,
      soundEnabled: true,
      soundType: 'chime',
    },
    updatedBy: 'system',
  });
}

function buildBusiness(
  overrides: Partial<Business['teamNotifications']> = {},
): Business {
  const business = Business.create({
    id: 'business-1',
    ownerId: 'owner',
    slug: 'acme',
    name: 'Acme Salon',
    industry: 'salon_and_beauty',
    defaultTimeZone: 'UTC',
    createdBy: 'owner',
  });
  return business.updateTeamNotifications({
    ...business.teamNotifications,
    ...overrides,
    updatedBy: 'owner',
  });
}

const SNAPSHOT: BookingTeamNotificationSnapshot = {
  id: 'booking-1',
  bookingId: 'BK-0001',
  bookingStartTime: '2026-06-16T10:00:00.000Z',
  bookingEndTime: '2026-06-16T10:30:00.000Z',
  serviceTitle: 'Haircut',
  userId: 'staff-focus',
  customerId: 'customer-1',
};

function buildJob(
  overrides: Partial<BookingTeamNotificationJobData> = {},
): BookingTeamNotificationJob {
  return {
    data: {
      event: 'booking_created',
      businessId: 'business-1',
      actorUserId: 'actor',
      booking: SNAPSHOT,
      ...overrides,
    },
  } as BookingTeamNotificationJob;
}

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('BookingTeamNotificationProcessor', () => {
  let processor: BookingTeamNotificationProcessor;
  let dispatch: jest.Mock<Promise<void>, [NotificationDispatchInput]>;
  let sendEmail: jest.Mock<
    Promise<unknown>,
    [SendEmailOptions<'booking-team-notification'>]
  >;
  let findBusiness: jest.Mock;
  let findTeam: jest.Mock;

  const team = [
    buildUser('actor', 'Admin', 'all'),
    buildUser('owner-all', 'Business Owner', 'all'),
    buildUser('staff-focus', 'Standard', 'focus'), // assigned to SNAPSHOT
    buildUser('other-focus', 'Standard', 'focus'),
    buildUser('muted', 'Enhanced', 'none'),
    buildUser('no-access', 'No Access', 'all'),
    buildUser('invited', 'Standard', 'all', 'invited'),
  ];

  const dispatchedTo = () =>
    dispatch.mock.calls.map(([input]) => input.userId).sort();
  const emailedTo = () =>
    sendEmail.mock.calls.map(([input]) => input.to).sort();

  beforeEach(async () => {
    dispatch = jest
      .fn<Promise<void>, [NotificationDispatchInput]>()
      .mockResolvedValue(undefined);
    sendEmail = jest
      .fn<Promise<unknown>, [SendEmailOptions<'booking-team-notification'>]>()
      .mockResolvedValue(ok(undefined));
    findBusiness = jest.fn().mockResolvedValue(ok(buildBusiness()));
    findTeam = jest.fn().mockResolvedValue(ok(team));

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        BookingTeamNotificationProcessor,
        { provide: IBusinessRepository, useValue: { findById: findBusiness } },
        { provide: IUserRepository, useValue: { findAllByBusiness: findTeam } },
        {
          provide: ICustomerRepository,
          useValue: {
            findById: jest
              .fn()
              .mockResolvedValue(
                ok({ name: { firstName: 'Jane', lastName: 'Doe' } }),
              ),
          },
        },
        { provide: NotificationDispatchService, useValue: { dispatch } },
        { provide: PikslotEmailService, useValue: { sendEmail } },
        {
          provide: ConfigService,
          useValue: { get: () => 'https://app.pikslots.com/' },
        },
      ],
    }).compile();

    processor = moduleRef.get(BookingTeamNotificationProcessor);
  });

  describe('business toggles', () => {
    it.each([
      ['booking_created', { notifyBookingConfirmation: false }],
      ['booking_updated', { notifyBookingChanges: false }],
      ['booking_cancelled', { notifyBookingCancellations: false }],
    ] as const)(
      'sends nothing for %s when its toggle is off',
      async (event, toggles) => {
        findBusiness.mockResolvedValue(
          ok(buildBusiness({ ...toggles, extraCCEmails: ['cc@acme.com'] })),
        );

        await processor.process(buildJob({ event }));

        expect(findTeam).not.toHaveBeenCalled();
        expect(dispatch).not.toHaveBeenCalled();
        expect(sendEmail).not.toHaveBeenCalled();
      },
    );

    it('sends nothing when the business no longer exists', async () => {
      findBusiness.mockResolvedValue(ok(null));
      await processor.process(buildJob());
      expect(dispatch).not.toHaveBeenCalled();
    });
  });

  describe('recipient selection', () => {
    it('applies all / focus / none and skips the actor, No Access and non-active users', async () => {
      await processor.process(buildJob());

      expect(dispatchedTo()).toEqual(['owner-all', 'staff-focus']);
      expect(emailedTo()).toEqual([
        'owner-all@acme.com',
        'staff-focus@acme.com',
      ]);
    });

    it('only notifies Standard and Enhanced users in all mode about their own bookings', async () => {
      findTeam.mockResolvedValue(
        ok([
          buildUser('admin-all', 'Admin', 'all'),
          buildUser('standard-all', 'Standard', 'all'),
          buildUser('enhanced-all', 'Enhanced', 'all'),
          buildUser('assigned-standard', 'Standard', 'all'),
        ]),
      );

      await processor.process(
        buildJob({
          actorUserId: null,
          booking: { ...SNAPSHOT, userId: 'assigned-standard' },
        }),
      );

      expect(dispatchedTo()).toEqual(['admin-all', 'assigned-standard']);
      expect(emailedTo()).toEqual([
        'admin-all@acme.com',
        'assigned-standard@acme.com',
      ]);
    });

    it('notifies a Platform Owner about bookings in the business they are in, like a Business Owner', async () => {
      findTeam.mockResolvedValue(
        ok([buildUser('platform-owner', 'Platform Owner', 'all')]),
      );

      await processor.process(buildJob({ actorUserId: null }));

      expect(dispatchedTo()).toEqual(['platform-owner']);
      expect(emailedTo()).toEqual(['platform-owner@acme.com']);
    });

    it('notifies everyone eligible when the booking came from the public page (no actor)', async () => {
      await processor.process(buildJob({ actorUserId: null }));

      expect(dispatchedTo()).toEqual(['actor', 'owner-all', 'staff-focus']);
    });

    it('notifies both the previous and the new assignee in focus mode on reassignment', async () => {
      await processor.process(
        buildJob({
          event: 'booking_updated',
          booking: { ...SNAPSHOT, userId: 'other-focus' },
          previous: SNAPSHOT,
        }),
      );

      expect(dispatchedTo()).toEqual([
        'other-focus',
        'owner-all',
        'staff-focus',
      ]);

      const titleFor = (userId: string) =>
        dispatch.mock.calls.find(([input]) => input.userId === userId)?.[0]
          .title;
      expect(titleFor('staff-focus')).toBe('Booking reassigned');
      expect(titleFor('other-focus')).toBe('Booking assigned to you');
      expect(titleFor('owner-all')).toBe('Booking updated');
    });
  });

  describe('content', () => {
    it('dispatches a booking websocket notification scoped to the business', async () => {
      await processor.process(buildJob({ actorUserId: 'owner-all' }));

      expect(dispatch).toHaveBeenCalledWith({
        userId: 'staff-focus',
        businessId: 'business-1',
        kind: 'booking',
        iconClassName: 'calendar-check',
        title: 'New booking',
        message:
          'owner-all Test booked Jane Doe in for Haircut with you for June 16, 2026, 10:00 AM – 10:30 AM (UTC).',
        body: ['Booking BK-0001 has been created.'],
        href: '/home/bookings?bookingId=booking-1',
      });
    });

    it('includes the previous time when a booking is rescheduled', async () => {
      await processor.process(
        buildJob({
          event: 'booking_updated',
          actorUserId: 'owner-all',
          booking: {
            ...SNAPSHOT,
            bookingStartTime: '2026-06-16T12:00:00.000Z',
            bookingEndTime: '2026-06-16T12:30:00.000Z',
          },
          previous: SNAPSHOT,
        }),
      );

      const email = sendEmail.mock.calls[0][0];
      expect(email.subject).toBe('Booking rescheduled — BK-0001');
      expect(email.template).toBe('booking-team-notification');
      expect(email.context.timeRange).toBe(
        'June 16, 2026, 12:00 PM – 12:30 PM (UTC)',
      );
      expect(email.context.previousTimeRange).toBe(
        'June 16, 2026, 10:00 AM – 10:30 AM (UTC)',
      );
      expect(email.context.intro).toBe(
        "owner-all Test moved Jane Doe's Haircut booking to June 16, 2026, 12:00 PM – 12:30 PM (UTC).",
      );
    });

    it('says the customer booked when it came from the public page', async () => {
      await processor.process(buildJob({ actorUserId: null }));

      const toAssignee = sendEmail.mock.calls.find(
        ([email]) => email.to === 'staff-focus@acme.com',
      )?.[0];
      expect(toAssignee?.context.intro).toBe(
        'Jane Doe booked Haircut with you for June 16, 2026, 10:00 AM – 10:30 AM (UTC).',
      );
    });

    it('says the customer did it when nobody on the team made the change', async () => {
      await processor.process(
        buildJob({ event: 'booking_cancelled', actorUserId: null }),
      );

      expect(sendEmail.mock.calls[0][0].context.intro).toBe(
        'Jane Doe cancelled their Haircut booking for June 16, 2026, 10:00 AM – 10:30 AM (UTC).',
      );
    });

    it("doesn't say who it was when the team member can't be found", async () => {
      await processor.process(
        buildJob({ event: 'booking_cancelled', actorUserId: 'gone' }),
      );

      expect(sendEmail.mock.calls[0][0].context.intro).toBe(
        "Jane Doe's Haircut booking for June 16, 2026, 10:00 AM – 10:30 AM (UTC) was cancelled.",
      );
    });

    it('links the email to the booking in the app', async () => {
      await processor.process(buildJob());

      expect(sendEmail.mock.calls[0][0].context.bookingUrl).toBe(
        'https://app.pikslots.com/home/bookings?bookingId=booking-1',
      );
    });

    it('leaves the link out for a deleted booking, which the app can no longer open', async () => {
      await processor.process(
        buildJob({
          event: 'booking_cancelled',
          booking: { ...SNAPSHOT, isDeleted: true },
        }),
      );

      expect(sendEmail.mock.calls[0][0].context.bookingUrl).toBe('');
      expect(dispatch.mock.calls[0][0].href).toBe('/home/bookings');
    });

    it('links a class booking to the bookings page, which has no page for it', async () => {
      await processor.process(
        buildJob({ booking: { ...SNAPSHOT, id: 'session-1', isClass: true } }),
      );

      expect(sendEmail.mock.calls[0][0].context.bookingUrl).toBe(
        'https://app.pikslots.com/home/bookings',
      );
      expect(dispatch.mock.calls[0][0].href).toBe('/home/bookings');
    });

    it('writes the date once, with the time', async () => {
      await processor.process(
        buildJob({
          booking: {
            ...SNAPSHOT,
            bookingStartTime: '2026-06-17T09:00:00.000Z',
            bookingEndTime: '2026-06-17T09:30:00.000Z',
          },
        }),
      );

      const email = sendEmail.mock.calls[0][0];
      expect(email.context).not.toHaveProperty('bookingDate');
      expect(email.context.timeRange).toBe(
        'June 17, 2026, 9:00 AM – 9:30 AM (UTC)',
      );
    });

    it('uses the business name as the sender name when none is customised', async () => {
      await processor.process(buildJob());
      expect(sendEmail.mock.calls[0][0].fromName).toBe('Acme Salon');
    });
  });

  describe('extra CC emails', () => {
    it('emails every CC address but never dispatches websocket events to them', async () => {
      findBusiness.mockResolvedValue(
        ok(buildBusiness({ extraCCEmails: ['cc1@acme.com', 'cc2@acme.com'] })),
      );
      findTeam.mockResolvedValue(ok([]));

      await processor.process(buildJob({ event: 'booking_cancelled' }));

      expect(dispatch).not.toHaveBeenCalled();
      expect(emailedTo()).toEqual(['cc1@acme.com', 'cc2@acme.com']);
      expect(sendEmail.mock.calls[0][0].subject).toBe(
        'Booking cancelled — BK-0001',
      );
    });
  });

  describe('failures', () => {
    it('throws when the business cannot be loaded so BullMQ retries', async () => {
      findBusiness.mockResolvedValue(
        err({
          kind: 'infrastructure',
          message: 'db down',
          timestamp: new Date(),
        }),
      );
      await expect(processor.process(buildJob())).rejects.toThrow();
    });

    it('throws when the team cannot be loaded so BullMQ retries', async () => {
      findTeam.mockResolvedValue(
        err({
          kind: 'infrastructure',
          message: 'db down',
          timestamp: new Date(),
        }),
      );
      await expect(processor.process(buildJob())).rejects.toThrow();
    });

    it('does not throw when an email fails (avoids re-notifying on retry)', async () => {
      sendEmail.mockResolvedValue(
        err({ kind: 'email_sending_failed', message: 'smtp down' }),
      );
      await expect(processor.process(buildJob())).resolves.toBeUndefined();
      expect(dispatch).toHaveBeenCalledTimes(2);
    });
  });
});
