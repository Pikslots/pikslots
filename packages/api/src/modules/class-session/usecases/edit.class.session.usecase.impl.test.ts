import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import {
  ClassSession,
  IClassSessionRepository,
  IUserRepository,
  type EditClassSessionCommand,
  type UserRole,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import type { BookingCustomerNotificationJobData } from '../../../shared/queue/jobs';
import { BOOKING_CUSTOMER_NOTIFICATION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { ClassSessionRepositoryTestImpl } from '../repository/class.session.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../repository/class.session.test.data';
import { ClassSessionGuestNotifications } from '../events/class.session.guest.notifications.helper';
import { EditClassSessionUseCaseImpl } from './edit.class.session.usecase.impl';
import {
  resetClassSessionTestDataBeforeEach,
  securityContextFor,
} from './class.session.test.helpers';

// class-session-yoga-1: business-1, user-standard-1, 3 seats, customer-1 + customer-2
function command(
  overrides: Partial<EditClassSessionCommand> = {},
): EditClassSessionCommand {
  return {
    id: 'class-session-yoga-1',
    userId: 'user-standard-1',
    startTime: '2026-12-16T09:00:00.000Z',
    endTime: '2026-12-16T10:00:00.000Z',
    cost: 20,
    durationInMins: 60,
    seats: 3,
    customerIds: ['customer-1', 'customer-2'],
    updatedBy: 'user-business-owner-1',
    ...overrides,
  };
}

const addBulk = jest.fn();

async function build(role: UserRole, userId?: string, businessId?: string) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      EditClassSessionUseCaseImpl,
      ClassSessionGuestNotifications,
      {
        provide: getQueueToken(BOOKING_CUSTOMER_NOTIFICATION_QUEUE),
        useValue: { addBulk },
      },
      {
        provide: IClassSessionRepository,
        useClass: ClassSessionRepositoryTestImpl,
      },
      { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      {
        provide: SecurityContext,
        useValue: securityContextFor(role, userId, businessId),
      },
    ],
  }).compile();
  return moduleRef.get(EditClassSessionUseCaseImpl);
}

const stored = (id: string) => CLASS_SESSION_TEST_DATA.find((s) => s.id === id);

describe('EditClassSessionUseCaseImpl', () => {
  resetClassSessionTestDataBeforeEach();
  beforeEach(() => addBulk.mockReset());

  it('refuses a move onto another session of the new provider', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    // class-session-pilates-1 runs 09:30–10:15 on 2026-12-16 for user-admin-1
    const result = await useCase.execute(command({ userId: 'user-admin-1' }));

    expect(!result.ok && result.error.kind).toBe('class_session_conflict');
  });

  it('does not count the session as a conflict with itself', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(
      command({
        startTime: '2026-12-16T09:30:00.000Z',
        endTime: '2026-12-16T10:30:00.000Z',
      }),
    );

    expect(result.ok).toBe(true);
  });

  it('rejects a duration that does not match the start and end', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(command({ durationInMins: 5 }));

    expect(!result.ok && result.error.kind).toBe('validation');
  });

  it('moves the session, swaps guests and keeps the class title', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(
      command({
        startTime: '2026-12-16T16:15:00.000Z',
        endTime: '2026-12-16T17:15:00.000Z',
        customerIds: ['customer-2', 'customer-3'],
      }),
    );

    expect(result.ok).toBe(true);
    const saved = stored('class-session-yoga-1');
    expect(saved?.startTime).toBe('2026-12-16T16:15:00.000Z');
    expect(saved?.guestCustomerIds).toEqual(['customer-2', 'customer-3']);
    expect(saved?.title).toBe('Morning Yoga Flow');
  });

  it('raises seats and adds a guest in the same edit', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(
      command({
        seats: 4,
        customerIds: ['customer-1', 'customer-2', 'customer-3'],
      }),
    );

    expect(result.ok).toBe(true);
    expect(stored('class-session-yoga-1')?.seats).toBe(4);
  });

  it('rejects lowering seats below the guest count', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(command({ seats: 1 }));

    expect(!result.ok && result.error).toMatchObject({
      kind: 'seats_exceeded',
      guests: 2,
      seats: 1,
    });
    expect(stored('class-session-yoga-1')?.seats).toBe(3);
  });

  it('returns class_session_not_found for an unknown or deleted session', async () => {
    const useCase = await build('Platform Owner', 'user-platform-owner-1');

    const unknown = await useCase.execute(command({ id: 'nope' }));
    const deleted = await useCase.execute(
      command({ id: 'class-session-deleted-1' }),
    );

    expect(!unknown.ok && unknown.error.kind).toBe('class_session_not_found');
    expect(!deleted.ok && deleted.error.kind).toBe('class_session_not_found');
  });

  it('rejects a new provider from another business', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(
      command({ userId: 'user-business-owner-2' }),
    );

    expect(!result.ok && result.error.kind).toBe('user_not_found');
  });

  it('rejects a guest from another business', async () => {
    const useCase = await build('Admin', 'user-admin-1');

    const result = await useCase.execute(
      command({ customerIds: ['customer-business-2-1'] }),
    );

    expect(!result.ok && result.error.kind).toBe('customer_not_found');
  });

  it('lets a Standard user edit a session they run', async () => {
    const useCase = await build('Standard', 'user-standard-1');

    const result = await useCase.execute(command({ notes: 'Room 2' }));

    expect(result.ok).toBe(true);
    expect(stored('class-session-yoga-1')?.notes).toBe('Room 2');
  });

  it('stops a Standard user handing their session to someone else', async () => {
    const useCase = await build('Standard', 'user-standard-1');

    const result = await useCase.execute(command({ userId: 'user-admin-1' }));

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  it('stops a Standard user editing a session run by someone else', async () => {
    const useCase = await build('Standard', 'user-standard-1');

    const result = await useCase.execute(
      command({
        id: 'class-session-pilates-1',
        userId: 'user-standard-1',
        seats: 1,
        customerIds: ['customer-2'],
      }),
    );

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  it('stops an Admin from another business', async () => {
    const useCase = await build('Admin', 'user-admin-x', 'business-2');

    const result = await useCase.execute(command());

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  describe('guest emails', () => {
    const moved = {
      startTime: '2099-12-16T16:15:00.000Z',
      endTime: '2099-12-16T17:15:00.000Z',
    };
    const jobs = () =>
      addBulk.mock.calls.flatMap(
        ([bulk]: [
          { name: string; data: BookingCustomerNotificationJobData }[],
        ]) => bulk,
      );

    it('queues one job per guest, with the old and the new time', async () => {
      const useCase = await build('Admin', 'user-admin-1');

      await useCase.execute(command(moved));

      expect(jobs().map((job) => job.data.booking.customerId)).toEqual([
        'customer-1',
        'customer-2',
      ]);
      const [first, second] = jobs();
      expect(first).toMatchObject({
        name: 'booking_updated',
        data: {
          event: 'booking_updated',
          businessId: 'business-1',
          actor: 'team',
          booking: {
            bookingStartTime: moved.startTime,
            bookingEndTime: moved.endTime,
            serviceTitle: 'Morning Yoga Flow',
            isClass: true,
          },
          previous: {
            bookingStartTime: '2026-12-16T09:00:00.000Z',
            bookingEndTime: '2026-12-16T10:00:00.000Z',
          },
        },
      });
      expect(first.data.booking.bookingRef).toMatch(/^BK/);
      expect(first.data.booking.bookingRef).not.toBe(
        second.data.booking.bookingRef,
      );
    });

    it('queues a job when only the instructor changes', async () => {
      const useCase = await build('Admin', 'user-admin-1');
      await useCase.execute(command(moved));
      addBulk.mockClear();

      await useCase.execute(command({ ...moved, userId: 'user-admin-1' }));

      expect(jobs()).toHaveLength(2);
      expect(jobs()[0].data.booking.userId).toBe('user-admin-1');
      expect(jobs()[0].data.previous?.userId).toBe('user-standard-1');
    });

    it('leaves out guests added or removed in the same edit', async () => {
      const useCase = await build('Admin', 'user-admin-1');

      await useCase.execute(
        command({ ...moved, customerIds: ['customer-2', 'customer-3'] }),
      );

      expect(jobs().map((job) => job.data.booking.customerId)).toEqual([
        'customer-2',
      ]);
    });

    it('queues nothing when the time and instructor stay the same', async () => {
      const useCase = await build('Admin', 'user-admin-1');
      await useCase.execute(command(moved));
      addBulk.mockClear();

      await useCase.execute(
        command({
          startTime: '2099-12-16T16:15:00Z', // the same time, written another way
          endTime: '2099-12-16T17:15:00Z',
          notes: 'Room 2',
          cost: 25,
        }),
      );

      expect(addBulk).not.toHaveBeenCalled();
    });

    it('queues nothing when the new time has already passed', async () => {
      const useCase = await build('Admin', 'user-admin-1');

      await useCase.execute(
        command({
          startTime: '2025-12-16T09:00:00.000Z',
          endTime: '2025-12-16T10:00:00.000Z',
        }),
      );

      expect(addBulk).not.toHaveBeenCalled();
    });

    it('still saves the change when the queue is down', async () => {
      addBulk.mockRejectedValue(new Error('redis is down'));
      const useCase = await build('Admin', 'user-admin-1');

      const result = await useCase.execute(command(moved));

      expect(result.ok).toBe(true);
      expect(stored('class-session-yoga-1')?.startTime).toBe(moved.startTime);
    });
  });

  describe('the Cancelled label', () => {
    const future = {
      startTime: '2099-12-16T09:00:00.000Z',
      endTime: '2099-12-16T10:00:00.000Z',
    };

    /** The yoga session, in the future and labelled as given. */
    function seed(label: string | null): void {
      const index = CLASS_SESSION_TEST_DATA.findIndex(
        (s) => s.id === 'class-session-yoga-1',
      );
      CLASS_SESSION_TEST_DATA[index] = ClassSession.reconstitute({
        ...CLASS_SESSION_TEST_DATA[index].toProps(),
        ...future,
        label,
      });
    }

    /** Another active session of the same provider at the same time. */
    function occupyTheTime(): void {
      const yoga = stored('class-session-yoga-1');
      CLASS_SESSION_TEST_DATA.push(
        ClassSession.reconstitute({
          ...yoga!.toProps(),
          id: 'class-session-same-time',
          label: null,
        }),
      );
    }

    it('emails the cancellation to the guests already booked, once', async () => {
      seed('Confirmed');
      const useCase = await build('Admin', 'user-admin-1');

      const result = await useCase.execute(
        command({
          ...future,
          label: 'Cancelled',
          customerIds: ['customer-1', 'customer-2', 'customer-3'],
        }),
      );

      expect(result.ok).toBe(true);
      expect(stored('class-session-yoga-1')?.isCancelled).toBe(true);
      expect(addBulk).toHaveBeenCalledTimes(1);
      const jobs = (
        addBulk.mock.calls as [
          { name: string; data: BookingCustomerNotificationJobData }[],
        ][]
      )[0][0];
      expect(jobs.map((j) => [j.name, j.data.booking.customerId])).toEqual([
        ['booking_cancelled', 'customer-1'],
        ['booking_cancelled', 'customer-2'],
      ]);
    });

    it('edits a cancelled session without a conflict check or emails', async () => {
      seed('Cancelled');
      occupyTheTime();
      const useCase = await build('Admin', 'user-admin-1');

      const result = await useCase.execute(
        command({
          startTime: '2099-12-16T09:15:00.000Z',
          endTime: '2099-12-16T10:15:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
      expect(addBulk).not.toHaveBeenCalled();
    });

    it('makes a cancelled session active again when its time is free', async () => {
      seed('Cancelled');
      const useCase = await build('Admin', 'user-admin-1');

      const result = await useCase.execute(
        command({ ...future, label: 'Confirmed' }),
      );

      expect(result.ok).toBe(true);
      expect(stored('class-session-yoga-1')?.isCancelled).toBe(false);
    });

    it('refuses to make it active again when its time was taken', async () => {
      seed('Cancelled');
      occupyTheTime();
      const useCase = await build('Admin', 'user-admin-1');

      const result = await useCase.execute(command({ ...future, label: null }));

      expect(!result.ok && result.error.kind).toBe('class_session_conflict');
      expect(stored('class-session-yoga-1')?.isCancelled).toBe(true);
    });
  });
});
