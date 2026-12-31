import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  DeleteBookingCommand,
  IBookingRepository,
  BookingNotFoundError,
  UnauthorizedError,
  InfrastructureError,
  err,
} from '@pikslots/domain';
import { BOOKING_TEST_DATA } from '../repository/booking.test.data';
import { BookingRepositoryTestImpl } from '../repository/booking.repository.fake.impl';
import { DeleteBookingUseCaseImpl } from './delete.booking.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import type {
  BookingCustomerNotificationJobData,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';

jest.mock('uuid', () => ({
  v7: () => 'mock-generated-id',
}));

function buildCommand(
  overrides: Partial<DeleteBookingCommand> = {},
): DeleteBookingCommand {
  return {
    id: 'booking-1',
    deletedBy: 'user-standard-1',
    ...overrides,
  };
}

describe('DeleteBookingUseCaseImpl', () => {
  let teamNotificationAdd: jest.Mock;
  let customerNotificationAdd: jest.Mock;
  let useCase: DeleteBookingUseCaseImpl;
  let repository: BookingRepositoryTestImpl;
  let securityContext: SecurityContext;
  let originalData: typeof BOOKING_TEST_DATA;

  beforeEach(async () => {
    if (!originalData) originalData = [...BOOKING_TEST_DATA];
    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...originalData);

    securityContext = {
      userId: 'user-standard-1',
      role: 'Standard',
      businessId: 'business-1',
    };

    teamNotificationAdd = jest.fn().mockResolvedValue(undefined);
    customerNotificationAdd = jest.fn().mockResolvedValue(undefined);

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteBookingUseCaseImpl,
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: getQueueToken(BOOKING_TEAM_NOTIFICATION_QUEUE),
          useValue: { add: teamNotificationAdd },
        },
        {
          provide: getQueueToken(BOOKING_CUSTOMER_NOTIFICATION_QUEUE),
          useValue: { add: customerNotificationAdd },
        },
      ],
    }).compile();

    useCase = moduleRef.get(DeleteBookingUseCaseImpl);
    repository = moduleRef.get(IBookingRepository);
  });

  describe('authorization', () => {
    it('allows a Platform Owner to delete any booking regardless of business', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-999',
      });

      const result = await useCase.execute(buildCommand({ id: 'booking-1' }));

      expect(result.ok).toBe(true);
    });

    it('allows a Business Owner to delete a booking within their own business, even if not the booked user', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // owned by user-standard-1, business-1

      expect(result.ok).toBe(true);
    });

    it('denies a Business Owner acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // business-1

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('allows an Admin to delete a booking within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'booking-3' })); // user-enhanced-1, business-1

      expect(result.ok).toBe(true);
    });

    it('denies an Admin acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'booking-3' })); // business-1

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('rejects an Enhanced user to delete a booking within their own business, even if not the booked user', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // owned by user-standard-1

      expect(result.ok).toBe(false);
    });

    it('denies an Enhanced user acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // business-1

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('rejects a Standard user to delete their own booking', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // owned by user-standard-1

      expect(result.ok).toBe(false);
    });

    it("denies a Standard user deleting someone else's booking, even in the same business", async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'booking-3' })); // owned by user-enhanced-1

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('denies a Standard user deleting their own booking under a mismatched business context', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'booking-1' })); // record's businessId is business-1

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('not found', () => {
    it('returns BookingNotFoundError when the booking does not exist', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'booking-nonexistent' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BookingNotFoundError).kind).toBe(
          'booking_not_found',
        );
      }
    });

    it('returns BookingNotFoundError for a soft-deleted booking (findById excludes deleted rows)', async () => {
      const result = await useCase.execute(buildCommand({ id: 'booking-4' })); // soft-deleted in fixture

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BookingNotFoundError).kind).toBe(
          'booking_not_found',
        );
      }
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from findById', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(err(infraError));
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('repository interactions', () => {
    it('calls findById with the command id', async () => {
      const findByIdSpy = jest.spyOn(repository, 'findById');

      await useCase.execute(buildCommand({ id: 'booking-1' }));

      expect(findByIdSpy).toHaveBeenCalledTimes(1);
      expect(findByIdSpy).toHaveBeenCalledWith('booking-1');
    });
  });

  describe('successful deletion', () => {
    it('sets deletedBy from the command, not from securityContext.userId', async () => {
      // Business Owner deletes on behalf of the booked user; deletedBy should
      // reflect whatever the command specifies, which the use case passes
      // straight through to softDelete(command.deletedBy).
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      await useCase.execute(
        buildCommand({ id: 'booking-1', deletedBy: 'user-business-owner-1' }),
      );

      const stored = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');
      expect(stored?.deletedBy).toBe('user-business-owner-1');
    });
  });

  describe('team notifications', () => {
    it('enqueues booking_cancelled with a snapshot of the cancelled booking', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      await useCase.execute(
        buildCommand({ id: 'booking-1', deletedBy: 'user-business-owner-1' }),
      );

      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = teamNotificationAdd.mock.calls[0] as [
        string,
        BookingTeamNotificationJobData,
      ];
      expect(jobName).toBe('booking_cancelled');
      expect(payload.event).toBe('booking_cancelled');
      expect(payload.businessId).toBe('business-1');
      expect(payload.actorUserId).toBe('user-business-owner-1');
      expect(payload.booking.id).toBe('booking-1');
    });

    it.each(['cancelled', 'no_show'] as const)(
      'tells nobody when the deleted booking was already %s',
      async (status) => {
        Object.assign(securityContext, {
          userId: 'user-business-owner-1',
          role: 'Business Owner',
          businessId: 'business-1',
        });
        const index = BOOKING_TEST_DATA.findIndex((b) => b.id === 'booking-1');
        const booking = BOOKING_TEST_DATA[index];
        BOOKING_TEST_DATA[index] = booking.update({
          bookingStartTime: booking.bookingStartTime,
          bookingEndTime: booking.bookingEndTime,
          serviceId: booking.serviceId,
          customerId: booking.customerId,
          userId: booking.userId!,
          updatedBy: 'user-business-owner-1',
          status,
        });

        const result = await useCase.execute(
          buildCommand({ id: 'booking-1', deletedBy: 'user-business-owner-1' }),
        );

        expect(result.ok).toBe(true);
        expect(teamNotificationAdd).not.toHaveBeenCalled();
        expect(customerNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it('does not enqueue when the booking does not exist', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      await useCase.execute(buildCommand({ id: 'does-not-exist' }));
      expect(teamNotificationAdd).not.toHaveBeenCalled();
    });
  });

  describe('customer notifications', () => {
    // the fixtures are dated 2024: put the clock before them so they are upcoming
    beforeEach(() => {
      jest.useFakeTimers({
        now: new Date('2024-08-01T00:00:00.000Z'),
        advanceTimers: true,
      });
    });
    afterEach(() => {
      jest.useRealTimers();
    });

    it('enqueues booking_cancelled for the customer with the booking reference and price', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      await useCase.execute(
        buildCommand({ id: 'booking-1', deletedBy: 'user-business-owner-1' }),
      );

      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = customerNotificationAdd.mock.calls[0] as [
        string,
        BookingCustomerNotificationJobData,
      ];
      expect(jobName).toBe('booking_cancelled');
      expect(payload).toEqual({
        event: 'booking_cancelled',
        businessId: 'business-1',
        actor: 'team',
        booking: {
          bookingId: 'booking-1',
          bookingRef: 'BK0000001',
          bookingStartTime: '2024-08-10T09:00:00.000Z',
          bookingEndTime: '2024-08-10T09:30:00.000Z',
          serviceTitle: 'Haircut',
          price: 25,
          userId: 'user-standard-1',
          customerId: 'customer-1',
          isClass: false,
        },
      });
    });

    it('does not tell the customer about a booking that already started, but still tells the team', async () => {
      jest.setSystemTime(new Date('2024-08-10T09:00:00.000Z')); // the moment booking-1 starts
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ id: 'booking-1', deletedBy: 'user-business-owner-1' }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
    });

    it('does not enqueue when the delete is rejected', async () => {
      await useCase.execute(buildCommand({ id: 'does-not-exist' }));
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });
  });
});
