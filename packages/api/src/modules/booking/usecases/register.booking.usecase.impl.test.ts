import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BookingConflictError,
  Booking,
  CustomerNotFoundError,
  err,
  IBookingRepository,
  IBusinessRepository,
  InfrastructureError,
  IServiceRepository,
  MAX_BOOKING_DAYS_AHEAD,
  RegisterBookingCommand,
  ServiceNotFoundError,
  UnauthorizedError,
  UserNotFoundError,
  ValidationError,
} from '@pikslots/domain';
import { BOOKING_TEST_DATA } from '../repository/booking.test.data';
import { BookingRepositoryTestImpl } from '../repository/booking.repository.fake.impl';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { ServiceRepositoryTestImpl } from '../../service/repository/service.repository.fake.impl';
import { RegisterBookingUseCaseImpl } from './register.booking.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import type {
  BookingCustomerNotificationJobData,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { TeamMemberAvailabilityService } from '../../user/services/team.member.availability.service';
import { TeamMemberAvailabilityFake } from '../../user/services/team.member.availability.service.fake';

jest.mock('uuid', () => ({
  v7: () => 'mock-generated-id',
}));

function buildCommand(
  overrides: Partial<RegisterBookingCommand> = {},
): RegisterBookingCommand {
  return {
    businessId: 'business-1',
    userId: 'user-standard-1',
    serviceId: 'service-haircut-1',
    customerId: 'customer-1',
    bookingStartTime: '2024-09-05T09:00:00.000Z',
    bookingEndTime: '2024-09-05T09:30:00.000Z',
    createdBy: 'customer-1',
    ...overrides,
  };
}

const INFRA_ERROR: InfrastructureError = {
  kind: 'infrastructure',
  message: 'db down',
  timestamp: new Date(),
  cause: new Error('db down'),
};

describe('RegisterBookingUseCaseImpl', () => {
  let teamNotificationAdd: jest.Mock;
  let customerNotificationAdd: jest.Mock;
  let useCase: RegisterBookingUseCaseImpl;
  let repository: BookingRepositoryTestImpl;
  let businessRepository: BusinessRepositoryTestImpl;
  let serviceRepository: ServiceRepositoryTestImpl;
  let securityContext: SecurityContext;
  let availability: TeamMemberAvailabilityFake;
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
        RegisterBookingUseCaseImpl,
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        { provide: IServiceRepository, useClass: ServiceRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: TeamMemberAvailabilityService,
          useClass: TeamMemberAvailabilityFake,
        },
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

    useCase = moduleRef.get(RegisterBookingUseCaseImpl);
    repository = moduleRef.get(IBookingRepository);
    businessRepository = moduleRef.get(IBusinessRepository);
    serviceRepository = moduleRef.get(IServiceRepository);
    availability = moduleRef.get(TeamMemberAvailabilityService);
  });

  describe('authorization', () => {
    // NOTE: These tests assert the INTENDED behavior (matching every sibling
    // use case's `if (!Booking.canX(...))` pattern). As of this writing, the
    // use case has the condition inverted (`if (Booking.canRegisterBooking(...))`),
    // so these will currently FAIL — see the flag above the test file.

    it('allows a Platform Owner to create a booking for anyone', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-999',
      });

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('allows a Business Owner to create a booking for anyone within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('denies a Business Owner acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-2',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('allows an Admin to create a booking for anyone within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ userId: 'user-enhanced-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('denies an Admin acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-2',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({ userId: 'user-enhanced-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('allows an Enhanced user to create a booking for anyone within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('denies an Enhanced user acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-2',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('allows a Standard user to create a booking for themselves', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('denies a Standard user creating a booking for someone else', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({ userId: 'user-enhanced-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('denies a Standard user creating a booking for themselves under a mismatched business', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-2',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({ userId: 'user-standard-1', businessId: 'business-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });
  });

  describe('team member availability', () => {
    it('refuses a time the team member is off, saying why', async () => {
      availability.reasons = ['time_off', 'break'];
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.error).toMatchObject({
          kind: 'team_member_unavailable',
          reasons: ['time_off', 'break'],
          message: 'The team member is on time off at this time',
        });
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('books the time anyway when asked to, without looking at availability', async () => {
      availability.reasons = ['outside_working_hours'];
      const check = jest.spyOn(availability, 'findUnavailableReasons');

      const result = await useCase.execute(
        buildCommand({ ignoreAvailability: true }),
      );

      expect(result.ok).toBe(true);
      expect(check).not.toHaveBeenCalled();
    });

    it('still refuses a time another booking has, even when asked to ignore availability', async () => {
      // booking-6 occupies user-enhanced-1, 2024-09-01T10:00Z–11:00Z
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
      });

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          userId: 'user-enhanced-1',
          bookingStartTime: '2024-09-01T10:15:00.000Z',
          bookingEndTime: '2024-09-01T10:45:00.000Z',
          ignoreAvailability: true,
        }),
      );

      expect(!result.ok && result.error.kind).toBe('booking_conflict');
    });
  });

  describe('conflict detection', () => {
    it('rejects creation when the time slot overlaps another booking for the same team member', async () => {
      // booking-6 occupies user-enhanced-1, 2024-09-01T10:00Z–11:00Z
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
      });
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          userId: 'user-enhanced-1',
          bookingStartTime: '2024-09-01T10:15:00.000Z',
          bookingEndTime: '2024-09-01T10:45:00.000Z',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BookingConflictError).kind).toBe(
          'booking_conflict',
        );
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('allows two team members to be booked at the same time', async () => {
      // booking-6 occupies user-enhanced-1, 2024-09-01T10:00Z–11:00Z
      const result = await useCase.execute(
        buildCommand({
          userId: 'user-standard-1',
          bookingStartTime: '2024-09-01T10:00:00.000Z',
          bookingEndTime: '2024-09-01T11:00:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('rejects creation while the team member runs a class session', async () => {
      // class-session-yoga-1: user-standard-1, 2026-12-16T09:00Z–10:00Z
      const result = await useCase.execute(
        buildCommand({
          userId: 'user-standard-1',
          bookingStartTime: '2026-12-16T09:30:00.000Z',
          bookingEndTime: '2026-12-16T10:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('booking_conflict');
    });

    it('allows a booking that starts exactly when the class session ends', async () => {
      const result = await useCase.execute(
        buildCommand({
          userId: 'user-standard-1',
          bookingStartTime: '2026-12-16T10:00:00.000Z',
          bookingEndTime: '2026-12-16T10:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('allows creation when the time slot does not overlap any existing booking', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bookingStartTime: '2024-09-03T15:00:00.000Z',
          bookingEndTime: '2024-09-03T15:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('does not treat a booking in a different business as a conflict', async () => {
      // booking-5 occupies business-2, 2024-08-13T09:00Z–09:30Z
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bookingStartTime: '2024-08-13T09:00:00.000Z',
          bookingEndTime: '2024-08-13T09:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('does not exclude any booking id during creation (no self-exclusion needed for a new booking)', async () => {
      const conflictSpy = jest.spyOn(repository, 'hasConflict');

      await useCase.execute(buildCommand());

      expect(conflictSpy).toHaveBeenCalledWith(
        'business-1',
        'user-standard-1',
        expect.any(String),
        expect.any(String),
      );
      // called with exactly 4 args — no excludeBookingId, unlike EditBookingUseCaseImpl
      expect(conflictSpy.mock.calls[0]).toHaveLength(4);
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from hasConflict', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to check booking conflict',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(repository, 'hasConflict')
        .mockResolvedValueOnce(err(infraError));
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(saveSpy).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from save', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to save booking',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'save').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });
  });

  describe('repository interactions', () => {
    it('calls hasConflict with the command businessId, userId and times', async () => {
      const conflictSpy = jest.spyOn(repository, 'hasConflict');
      const command = buildCommand({
        businessId: 'business-1',
        bookingStartTime: '2024-09-05T09:00:00.000Z',
        bookingEndTime: '2024-09-05T09:30:00.000Z',
      });

      await useCase.execute(command);

      expect(conflictSpy).toHaveBeenCalledTimes(1);
      expect(conflictSpy).toHaveBeenCalledWith(
        command.businessId,
        command.userId,
        command.bookingStartTime,
        command.bookingEndTime,
      );
    });

    it('calls save with a Booking entity matching the command, only after conflict check passes', async () => {
      const saveSpy = jest.spyOn(repository, 'save');
      const command = buildCommand({
        businessId: 'business-1',
        userId: 'user-standard-1',
        serviceId: 'service-massage-1',
        customerId: 'customer-3',
        bookingStartTime: '2024-09-06T11:00:00.000Z',
        bookingEndTime: '2024-09-06T12:00:00.000Z',
        createdBy: 'customer-9',
      });

      await useCase.execute(command);

      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mock-generated-id',
          businessId: command.businessId,
          serviceId: command.serviceId,
          customerId: command.customerId,
          bookingStartTime: command.bookingStartTime,
          bookingEndTime: command.bookingEndTime,
          createdBy: command.createdBy,
        }),
      );
    });
  });

  describe('successful creation', () => {
    it('generates a bookingId derived from the created uuid via Booking.createUniqueBookingId', async () => {
      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.id).toBe('mock-generated-id');
        expect(result.value.bookingId).toBe(
          Booking.createUniqueBookingId('mock-generated-id'),
        );
      }
    });

    it('persists all command fields onto the created booking', async () => {
      const command = buildCommand({
        businessId: 'business-1',
        userId: 'user-standard-1',
        serviceId: 'service-haircut-1',
        customerId: 'customer-1',
        bookingStartTime: '2024-09-07T09:00:00.000Z',
        bookingEndTime: '2024-09-07T09:30:00.000Z',
        createdBy: 'customer-1',
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.businessId).toBe(command.businessId);
        expect(result.value.serviceId).toBe(command.serviceId);
        expect(result.value.customerId).toBe(command.customerId);
        expect(result.value.bookingStartTime).toBe(command.bookingStartTime);
        expect(result.value.bookingEndTime).toBe(command.bookingEndTime);
        expect(result.value.serviceSnapshot).toEqual({
          title: 'Haircut & Style',
          durationInMins: 30,
          cost: 40,
          colorCode: '#F4A261',
        });
        expect(result.value.createdBy).toBe(command.createdBy);
        expect(result.value.isDeleted).toBe(false);
        expect(result.value.deletedAt).toBeNull();
        expect(result.value.deletedBy).toBeNull();
      }

      const persisted = BOOKING_TEST_DATA.find(
        (b) => b.id === 'mock-generated-id',
      );
      expect(persisted).toBeDefined();
    });

    it('creates a booking that starts in 5 minutes, because staff bookings ignore the lead time', async () => {
      // Only the public booking API applies the business's lead time.
      const start = new Date(Date.now() + 5 * 60 * 1000);
      const end = new Date(start.getTime() + 30 * 60 * 1000);

      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: start.toISOString(),
          bookingEndTime: end.toISOString(),
        }),
      );

      expect(result.ok).toBe(true);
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

    it('enqueues booking_created for the customer when the booking is confirmed', async () => {
      const result = await useCase.execute(
        buildCommand({ status: 'confirmed' }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = customerNotificationAdd.mock.calls[0] as [
        string,
        BookingCustomerNotificationJobData,
      ];
      expect(jobName).toBe('booking_created');
      expect(payload).toEqual({
        event: 'booking_created',
        businessId: 'business-1',
        booking: {
          bookingId: result.value.id,
          bookingRef: result.value.bookingId,
          bookingStartTime: '2024-09-05T09:00:00.000Z',
          bookingEndTime: '2024-09-05T09:30:00.000Z',
          serviceTitle: 'Haircut & Style',
          price: 40,
          userId: 'user-standard-1',
          customerId: 'customer-1',
          isClass: false,
        },
      });
    });

    it('does not confirm a booking entered after it started, but still tells the team', async () => {
      jest.setSystemTime(new Date('2024-09-05T09:00:00.000Z')); // the moment it starts

      const result = await useCase.execute(
        buildCommand({ status: 'confirmed' }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
    });

    it('does not enqueue for bookings that are not confirmed', async () => {
      const result = await useCase.execute(buildCommand({ status: 'pending' }));

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not enqueue when the booking is rejected', async () => {
      jest.spyOn(repository, 'save').mockResolvedValueOnce(
        err<InfrastructureError>({
          kind: 'infrastructure',
          message: 'db down',
          cause: 'db down',
          timestamp: new Date(),
        }),
      );

      const result = await useCase.execute(
        buildCommand({ status: 'confirmed' }),
      );

      expect(result.ok).toBe(false);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });
  });

  describe('team notifications', () => {
    it('enqueues booking_created regardless of status', async () => {
      const result = await useCase.execute(buildCommand({ status: 'pending' }));

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = teamNotificationAdd.mock.calls[0] as [
        string,
        BookingTeamNotificationJobData,
      ];
      expect(jobName).toBe('booking_created');
      expect(payload).toEqual({
        event: 'booking_created',
        businessId: result.value.businessId,
        actorUserId: securityContext.userId,
        booking: {
          id: result.value.id,
          bookingId: result.value.bookingId,
          bookingStartTime: result.value.bookingStartTime,
          bookingEndTime: result.value.bookingEndTime,
          serviceTitle: 'Haircut & Style',
          userId: result.value.userId,
          customerId: result.value.customerId,
        },
      });
    });
  });

  describe('records of the booking', () => {
    beforeEach(() => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });
    });

    it.each([
      ['belongs to another business', 'customer-business-2-1'],
      ['was deleted', 'customer-deleted-1'],
      ['does not exist', 'customer-missing'],
    ])(
      'returns CustomerNotFoundError and saves nothing when the customer %s',
      async (_, customerId) => {
        const saveSpy = jest.spyOn(repository, 'save');

        const result = await useCase.execute(buildCommand({ customerId }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as CustomerNotFoundError;
          expect(error.kind).toBe('customer_not_found');
          expect(error.value).toBe(customerId);
        }
        expect(saveSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
        expect(customerNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['belongs to another business', 'service-business-2-1'],
      ['was deleted', 'service-deleted-1'],
      ['does not exist', 'service-missing'],
    ])(
      'returns ServiceNotFoundError and saves nothing when the service %s',
      async (_, serviceId) => {
        const saveSpy = jest.spyOn(repository, 'save');

        const result = await useCase.execute(buildCommand({ serviceId }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as ServiceNotFoundError;
          expect(error.kind).toBe('service_not_found');
          expect(error.value).toBe(serviceId);
        }
        expect(saveSpy).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['belongs to another business', 'user-business-owner-2'],
      ['does not exist', 'user-missing'],
    ])(
      'returns UserNotFoundError and saves nothing when the team member %s',
      async (_, userId) => {
        const saveSpy = jest.spyOn(repository, 'save');

        const result = await useCase.execute(buildCommand({ userId }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as UserNotFoundError;
          expect(error.kind).toBe('user_not_found');
          expect(error.value).toBe(userId);
        }
        expect(saveSpy).not.toHaveBeenCalled();
      },
    );

    it('checks a Platform Owner against the business of the booking, not their own', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-2',
      });

      const result = await useCase.execute(
        buildCommand({ customerId: 'customer-business-2-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('customer_not_found');
    });

    it('propagates an InfrastructureError from checking the customer', async () => {
      jest
        .spyOn(businessRepository, 'doesCustomerBelongToBusiness')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('propagates an InfrastructureError from checking the service', async () => {
      jest
        .spyOn(serviceRepository, 'findById')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('propagates an InfrastructureError from checking the team member', async () => {
      jest
        .spyOn(businessRepository, 'doesTeamMemberBelongToBusiness')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });
  });

  describe('service snapshot', () => {
    it('takes the title and color from the service and the duration from the times', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: '2024-09-05T09:00:00.000Z',
          bookingEndTime: '2024-09-05T10:15:00.000Z',
        }),
      );

      expect(result.ok && result.value.serviceSnapshot).toEqual({
        title: 'Haircut & Style',
        durationInMins: 75,
        cost: 40,
        colorCode: '#F4A261',
      });
    });

    it('uses the price from the command when one is given', async () => {
      const result = await useCase.execute(buildCommand({ cost: 0 }));

      expect(result.ok && result.value.serviceSnapshot.cost).toBe(0);
      expect(result.ok && result.value.serviceSnapshot.title).toBe(
        'Haircut & Style',
      );
    });

    it('returns ServiceNotFoundError when the service does not exist', async () => {
      const result = await useCase.execute(
        buildCommand({ serviceId: 'service-does-not-exist' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('service_not_found');
    });
  });

  describe('times', () => {
    const inDays = (days: number) =>
      new Date(Date.now() + days * 86_400_000).toISOString();

    it.each([
      [
        'ends before it starts',
        '2024-09-05T10:00:00.000Z',
        '2024-09-05T09:00:00.000Z',
      ],
      ['has no length', '2024-09-05T09:00:00.000Z', '2024-09-05T09:00:00.000Z'],
      [
        'lasts longer than a day',
        '2024-09-05T09:00:00.000Z',
        '2024-09-06T09:01:00.000Z',
      ],
      ['lasts 30 days', '2024-09-05T09:00:00.000Z', '2024-10-05T09:00:00.000Z'],
      [
        'starts in the year 9999',
        '9999-01-01T09:00:00.000Z',
        '9999-01-01T10:00:00.000Z',
      ],
    ])(
      'returns a ValidationError and saves nothing when the booking %s',
      async (_, bookingStartTime, bookingEndTime) => {
        const saveSpy = jest.spyOn(repository, 'save');

        const result = await useCase.execute(
          buildCommand({ bookingStartTime, bookingEndTime }),
        );

        expect(result.ok).toBe(false);
        if (!result.ok)
          expect((result.error as ValidationError).kind).toBe('validation');
        expect(saveSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
        expect(customerNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it('accepts a booking that lasts exactly a day', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: '2024-09-05T09:00:00.000Z',
          bookingEndTime: '2024-09-06T09:00:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('accepts a booking that starts just inside the furthest allowed day', async () => {
      const start = inDays(MAX_BOOKING_DAYS_AHEAD - 1);
      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: start,
          bookingEndTime: new Date(Date.parse(start) + 1_800_000).toISOString(),
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('refuses a booking that starts past the furthest allowed day', async () => {
      const start = inDays(MAX_BOOKING_DAYS_AHEAD + 1);
      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: start,
          bookingEndTime: new Date(Date.parse(start) + 1_800_000).toISOString(),
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
    });
  });

  describe('status', () => {
    const ON_BOOKING_2 = {
      bookingStartTime: '2024-08-12T14:00:00.000Z',
      bookingEndTime: '2024-08-12T15:00:00.000Z',
    }; // where user-standard-1 already has booking-2

    it('is confirmed when the command leaves it out, and confirmed to the customer', async () => {
      const start = Date.now() + 86_400_000; // upcoming: a booking that has started isn't confirmed to the customer
      const result = await useCase.execute(
        buildCommand({
          bookingStartTime: new Date(start).toISOString(),
          bookingEndTime: new Date(start + 1_800_000).toISOString(),
        }),
      );

      expect(result.ok && result.value.status).toBe('confirmed');
      expect(customerNotificationAdd).toHaveBeenCalledWith(
        'booking_created',
        expect.objectContaining({ event: 'booking_created' }),
      );
    });

    it.each(['completed', 'no_show'] as const)(
      'refuses %s for a booking that has not started and saves nothing',
      async (status) => {
        const saveSpy = jest.spyOn(repository, 'save');

        const result = await useCase.execute(
          buildCommand({
            bookingStartTime: new Date(Date.now() + 86_400_000).toISOString(),
            bookingEndTime: new Date(Date.now() + 88_200_000).toISOString(),
            status,
          }),
        );

        expect(!result.ok && result.error).toMatchObject({
          kind: 'booking_status_not_allowed',
          status,
        });
        expect(saveSpy).not.toHaveBeenCalled();
      },
    );

    it('records a past visit as completed', async () => {
      const result = await useCase.execute(
        buildCommand({ status: 'completed' }),
      );

      expect(result.ok && result.value.status).toBe('completed');
    });

    it('records a no-show at a time that is taken, since it holds no time', async () => {
      const result = await useCase.execute(
        buildCommand({ ...ON_BOOKING_2, status: 'no_show' }),
      );

      expect(result.ok).toBe(true);
    });
  });
});
