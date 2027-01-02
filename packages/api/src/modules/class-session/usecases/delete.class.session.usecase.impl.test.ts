import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import {
  ClassSession,
  IClassSessionRepository,
  type UserRole,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BOOKING_CUSTOMER_NOTIFICATION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { ClassSessionRepositoryTestImpl } from '../repository/class.session.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../repository/class.session.test.data';
import { ClassSessionGuestNotifications } from '../events/class.session.guest.notifications.helper';
import { DeleteClassSessionUseCaseImpl } from './delete.class.session.usecase.impl';
import {
  resetClassSessionTestDataBeforeEach,
  securityContextFor,
} from './class.session.test.helpers';

const addBulk = jest.fn();

async function build(role: UserRole, userId?: string, businessId?: string) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      DeleteClassSessionUseCaseImpl,
      ClassSessionGuestNotifications,
      {
        provide: getQueueToken(BOOKING_CUSTOMER_NOTIFICATION_QUEUE),
        useValue: { addBulk },
      },
      {
        provide: IClassSessionRepository,
        useClass: ClassSessionRepositoryTestImpl,
      },
      {
        provide: SecurityContext,
        useValue: securityContextFor(role, userId, businessId),
      },
    ],
  }).compile();
  return moduleRef.get(DeleteClassSessionUseCaseImpl);
}

describe('DeleteClassSessionUseCaseImpl', () => {
  resetClassSessionTestDataBeforeEach();
  beforeEach(() => addBulk.mockReset());

  it.each(['Business Owner', 'Admin', 'Platform Owner'] as const)(
    'lets %s soft delete a session',
    async (role) => {
      const useCase = await build(role);

      const result = await useCase.execute({
        id: 'class-session-yoga-1',
        deletedBy: 'user-business-owner-1',
      });

      expect(result.ok).toBe(true);
      const row = CLASS_SESSION_TEST_DATA.find(
        (s) => s.id === 'class-session-yoga-1',
      );
      expect(row?.isDeleted).toBe(true);
      expect(row?.deletedBy).toBe('user-business-owner-1');
    },
  );

  it.each(['Enhanced', 'Standard'] as const)(
    'stops %s deleting, even a session they run',
    async (role) => {
      const useCase = await build(role, 'user-standard-1');

      const result = await useCase.execute({
        id: 'class-session-yoga-1',
        deletedBy: 'user-standard-1',
      });

      expect(!result.ok && result.error.kind).toBe('unauthorized');
    },
  );

  it('stops a Business Owner from another business', async () => {
    const useCase = await build(
      'Business Owner',
      'user-business-owner-2',
      'business-2',
    );

    const result = await useCase.execute({
      id: 'class-session-yoga-1',
      deletedBy: 'user-business-owner-2',
    });

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  it('returns class_session_not_found when already deleted', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute({
      id: 'class-session-deleted-1',
      deletedBy: 'user-business-owner-1',
    });

    expect(!result.ok && result.error.kind).toBe('class_session_not_found');
  });

  describe('guest emails', () => {
    const command = {
      id: 'class-session-yoga-1',
      deletedBy: 'user-business-owner-1',
    };

    /** The shared test data is in the past, where no one is emailed. */
    function moveToFuture(label: string | null = null): void {
      const index = CLASS_SESSION_TEST_DATA.findIndex(
        (s) => s.id === command.id,
      );
      CLASS_SESSION_TEST_DATA[index] = ClassSession.reconstitute({
        ...CLASS_SESSION_TEST_DATA[index].toProps(),
        startTime: '2099-12-16T09:00:00.000Z',
        endTime: '2099-12-16T10:00:00.000Z',
        label,
      });
    }

    it('queues one cancellation per guest', async () => {
      moveToFuture();
      const useCase = await build('Business Owner');

      await useCase.execute(command);

      const job = (customerId: string) => ({
        name: 'booking_cancelled',
        data: {
          event: 'booking_cancelled',
          businessId: 'business-1',
          actor: 'team',
          booking: {
            bookingRef: expect.stringMatching(/^BK/) as string,
            bookingStartTime: '2099-12-16T09:00:00.000Z',
            bookingEndTime: '2099-12-16T10:00:00.000Z',
            serviceTitle: 'Morning Yoga Flow',
            price: 20,
            userId: 'user-standard-1',
            customerId,
            isClass: true,
          },
        },
      });
      expect(addBulk).toHaveBeenCalledTimes(1);
      expect(addBulk).toHaveBeenCalledWith([
        job('customer-1'),
        job('customer-2'),
      ]);
    });

    it('queues nothing for a session that has already started', async () => {
      const useCase = await build('Business Owner');

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      expect(addBulk).not.toHaveBeenCalled();
    });

    it('queues nothing for a session that was already cancelled', async () => {
      moveToFuture('Cancelled');
      const useCase = await build('Business Owner');

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      expect(addBulk).not.toHaveBeenCalled();
    });

    it('queues nothing when the caller may not delete', async () => {
      moveToFuture();
      const useCase = await build('Standard', 'user-standard-1');

      await useCase.execute(command);

      expect(addBulk).not.toHaveBeenCalled();
    });

    it('still deletes the session when the queue is down', async () => {
      moveToFuture();
      addBulk.mockRejectedValue(new Error('redis is down'));
      const useCase = await build('Business Owner');

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
    });
  });
});
