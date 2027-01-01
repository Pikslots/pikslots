import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BookingConflictError,
  BookingNotFoundError,
  CustomerNotFoundError,
  EditBookingUseCaseCommand,
  err,
  IBookingRepository,
  IBusinessRepository,
  InfrastructureError,
  IServiceRepository,
  ServiceNotFoundError,
  UnauthorizedError,
  UserNotFoundError,
} from '@pikslots/domain';
import { BOOKING_TEST_DATA } from '../repository/booking.test.data';
import { BookingRepositoryTestImpl } from '../repository/booking.repository.fake.impl';
import { ServiceRepositoryTestImpl } from '../../service/repository/service.repository.fake.impl';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { EditBookingUseCaseImpl } from './edit.booking.usecase.impl';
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
  overrides: Partial<EditBookingUseCaseCommand> = {},
): EditBookingUseCaseCommand {
  return {
    bookingId: 'booking-1',
    bookingStartTime: '2024-08-11T09:00:00.000Z',
    bookingEndTime: '2024-08-11T09:30:00.000Z',
    serviceId: 'service-haircut-1',
    customerId: 'customer-1',
    userId: 'user-standard-1',
    updatedBy: 'user-standard-1',
    ...overrides,
  };
}

describe('EditBookingUseCaseImpl', () => {
  let teamNotificationAdd: jest.Mock;
  let customerNotificationAdd: jest.Mock;
  let useCase: EditBookingUseCaseImpl;
  let repository: BookingRepositoryTestImpl;
  let serviceRepository: ServiceRepositoryTestImpl;
  let businessRepository: BusinessRepositoryTestImpl;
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
        EditBookingUseCaseImpl,
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: IServiceRepository, useClass: ServiceRepositoryTestImpl },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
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

    useCase = moduleRef.get(EditBookingUseCaseImpl);
    repository = moduleRef.get(IBookingRepository);
    serviceRepository = moduleRef.get(IServiceRepository);
    businessRepository = moduleRef.get(IBusinessRepository);
    availability = moduleRef.get(TeamMemberAvailabilityService);
  });

  describe('authorization', () => {
    it('allows a Platform Owner to edit any booking regardless of business', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-999',
      });

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('allows a Business Owner to edit a booking within their own business, even if not the booked user', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // owned by user-standard-1
      );

      expect(result.ok).toBe(true);
    });

    it('denies a Business Owner acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // business-1
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('allows an Admin to edit a booking within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-3' }), // user-enhanced-1, business-1
      );

      expect(result.ok).toBe(true);
    });

    it('denies an Admin acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-3' }), // business-1
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('allows an Enhanced user to edit a booking within their own business, even if not the booked user', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // owned by user-standard-1
      );

      expect(result.ok).toBe(true);
    });

    it('denies an Enhanced user acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // business-1
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('allows a Standard user to edit their own booking', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // owned by user-standard-1
      );

      expect(result.ok).toBe(true);
    });

    it("denies a Standard user editing someone else's booking, even in the same business", async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-3' }), // owned by user-enhanced-1
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('denies a Standard user editing their own booking under a mismatched business context', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-2',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-1' }), // record's businessId is business-1
      );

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
        buildCommand({ bookingId: 'booking-nonexistent' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BookingNotFoundError).kind).toBe(
          'booking_not_found',
        );
      }
    });

    it('returns BookingNotFoundError for a soft-deleted booking (findById excludes deleted rows)', async () => {
      const result = await useCase.execute(
        buildCommand({ bookingId: 'booking-4' }), // soft-deleted in fixture
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BookingNotFoundError).kind).toBe(
          'booking_not_found',
        );
      }
    });
  });

  describe('team member availability', () => {
    const moved = {
      bookingId: 'booking-1',
      bookingStartTime: '2026-12-17T09:30:00.000Z',
      bookingEndTime: '2026-12-17T10:00:00.000Z',
    };

    it('refuses to move the booking to a time the team member is off, saying why', async () => {
      availability.reasons = ['outside_working_hours'];
      const updateSpy = jest.spyOn(repository, 'updateIfFree');

      const result = await useCase.execute(buildCommand(moved));

      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(result.error).toMatchObject({
          kind: 'team_member_unavailable',
          reasons: ['outside_working_hours'],
        });
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('moves the booking anyway when asked to', async () => {
      availability.reasons = ['outside_working_hours'];

      const result = await useCase.execute(
        buildCommand({ ...moved, ignoreAvailability: true }),
      );

      expect(result.ok).toBe(true);
    });

    it('does not look at availability when the time and team member stay the same', async () => {
      availability.reasons = ['time_off'];
      const existing = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1')!;

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          userId: existing.userId!,
          bookingStartTime: existing.bookingStartTime,
          bookingEndTime: existing.bookingEndTime,
          notes: 'Only the notes changed',
        }),
      );

      expect(result.ok).toBe(true);
    });
  });

  describe('conflict detection', () => {
    it('rejects the edit when the new time slot overlaps another booking for the same team member', async () => {
      // booking-6 occupies user-enhanced-1, 2024-09-01T10:00Z–11:00Z.
      // Moving booking-1 to that person and time should trigger a conflict,
      // even though booking-1's current team member is free.
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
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
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it("allows the edit when only another team member's booking overlaps", async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          userId: 'user-standard-1',
          bookingStartTime: '2024-09-01T10:15:00.000Z',
          bookingEndTime: '2024-09-01T10:45:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
    });

    it('rejects moving the booking onto a class session the team member runs', async () => {
      // class-session-yoga-1: user-standard-1, 2026-12-16T09:00Z–10:00Z
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2026-12-16T09:30:00.000Z',
          bookingEndTime: '2026-12-16T10:00:00.000Z',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('booking_conflict');
    });

    it('does not check for conflicts when the time and team member stay the same', async () => {
      const existing = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1')!;
      const conflictSpy = jest.spyOn(repository, 'hasConflict');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          userId: existing.userId!,
          bookingStartTime: existing.bookingStartTime,
          bookingEndTime: existing.bookingEndTime,
          notes: 'Only the notes changed',
        }),
      );

      expect(result.ok).toBe(true);
      expect(conflictSpy).not.toHaveBeenCalled();
    });

    it('allows the edit when the new time slot does not overlap any other booking', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-09-02T10:00:00.000Z',
          bookingEndTime: '2024-09-02T10:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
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
      const conflictSpy = jest.spyOn(repository, 'hasConflict');
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(conflictSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    });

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
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('propagates a BookingNotFoundError from update (e.g. race condition after findById)', async () => {
      const notFoundError: BookingNotFoundError = {
        kind: 'booking_not_found',
        by: 'id',
        value: 'booking-1',
        message: 'Booking not found for id: booking-1',
        timestamp: new Date(),
      };
      jest
        .spyOn(repository, 'update')
        .mockResolvedValueOnce(err(notFoundError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(notFoundError);
      }
    });

    it('propagates an InfrastructureError from update', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to update booking',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });
  });

  describe('repository interactions', () => {
    it('calls findById with the command bookingId', async () => {
      const findByIdSpy = jest.spyOn(repository, 'findById');

      await useCase.execute(buildCommand({ bookingId: 'booking-1' }));

      expect(findByIdSpy).toHaveBeenCalledTimes(1);
      expect(findByIdSpy).toHaveBeenCalledWith('booking-1');
    });

    it('calls hasConflict with the businessId from the found booking, the command userId and times, and the booking id as excludeBookingId', async () => {
      const conflictSpy = jest.spyOn(repository, 'hasConflict');
      const command = buildCommand({
        bookingId: 'booking-1',
        bookingStartTime: '2024-08-11T09:00:00.000Z',
        bookingEndTime: '2024-08-11T09:30:00.000Z',
      });

      await useCase.execute(command);

      expect(conflictSpy).toHaveBeenCalledTimes(1);
      expect(conflictSpy).toHaveBeenCalledWith(
        'business-1', // found.value.businessId, not command
        command.userId,
        command.bookingStartTime,
        command.bookingEndTime,
        'booking-1',
      );
    });

    it('calls update with an entity reflecting the command fields, only after conflict check passes', async () => {
      const updateSpy = jest.spyOn(repository, 'update');
      const command = buildCommand({
        bookingId: 'booking-1',
        bookingStartTime: '2024-08-13T09:00:00.000Z',
        bookingEndTime: '2024-08-13T09:45:00.000Z',
        serviceId: 'service-massage-1',
        customerId: 'customer-3',
        userId: 'user-standard-1',
        updatedBy: 'user-standard-1',
      });

      await useCase.execute(command);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'booking-1',
          bookingStartTime: command.bookingStartTime,
          bookingEndTime: command.bookingEndTime,
          serviceId: command.serviceId,
          customerId: command.customerId,
          userId: command.userId,
          updatedBy: command.updatedBy,
        }),
      );
    });
  });

  describe('successful edit', () => {
    it('returns ok(updatedBooking) and persists the updated fields', async () => {
      const command = buildCommand({
        bookingId: 'booking-1',
        bookingStartTime: '2024-08-14T13:00:00.000Z',
        bookingEndTime: '2024-08-14T13:30:00.000Z',
        serviceId: 'service-massage-1',
        customerId: 'customer-3',
        userId: 'user-standard-1',
        updatedBy: 'user-standard-1',
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.id).toBe('booking-1');
        expect(result.value.bookingStartTime).toBe(command.bookingStartTime);
        expect(result.value.bookingEndTime).toBe(command.bookingEndTime);
        expect(result.value.serviceId).toBe(command.serviceId);
        expect(result.value.customerId).toBe(command.customerId);
        expect(result.value.userId).toBe(command.userId);
        expect(result.value.updatedBy).toBe(command.updatedBy);
      }

      const persisted = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');
      expect(persisted).toBeDefined();
      expect(persisted?.bookingStartTime).toBe(command.bookingStartTime);
    });

    it('preserves identity and immutable fields not part of the edit', async () => {
      const before = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');

      await useCase.execute(buildCommand({ bookingId: 'booking-1' }));

      const after = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');
      expect(after?.id).toBe(before?.id);
      expect(after?.bookingId).toBe(before?.bookingId);
      expect(after?.businessId).toBe(before?.businessId);
      expect(after?.serviceSnapshot).toEqual(before?.serviceSnapshot);
      expect(after?.createdAt).toEqual(before?.createdAt);
      expect(after?.createdBy).toBe(before?.createdBy);
    });
  });

  describe('team notifications', () => {
    it('enqueues booking_updated with the current and previous snapshots', async () => {
      const before = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = teamNotificationAdd.mock.calls[0] as [
        string,
        BookingTeamNotificationJobData,
      ];
      expect(jobName).toBe('booking_updated');
      expect(payload.event).toBe('booking_updated');
      expect(payload.businessId).toBe('business-1');
      expect(payload.actorUserId).toBe('user-standard-1');
      expect(payload.booking.id).toBe('booking-1');
      expect(payload.booking.bookingStartTime).toBe('2024-08-14T13:00:00.000Z');
      expect(payload.previous?.id).toBe('booking-1');
      expect(payload.previous?.bookingStartTime).toBe(before?.bookingStartTime);
    });

    it('does not enqueue when the edit is rejected', async () => {
      await useCase.execute(buildCommand({ bookingId: 'does-not-exist' }));
      expect(teamNotificationAdd).not.toHaveBeenCalled();
    });
  });

  describe('service snapshot', () => {
    const massageSnapshot = {
      title: 'Deep Tissue Massage',
      durationInMins: 30, // the booking's length, not the service's 60
      cost: 90,
      colorCode: '#2A9D8F',
    };

    it('rebuilds the snapshot from the new service when the service changes', async () => {
      const findServiceSpy = jest.spyOn(serviceRepository, 'findById');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          serviceId: 'service-massage-1',
        }),
      );

      expect(findServiceSpy).toHaveBeenCalledWith('service-massage-1');
      expect(result.ok && result.value.serviceSnapshot).toEqual(
        massageSnapshot,
      );
      const persisted = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');
      expect(persisted?.serviceSnapshot).toEqual(massageSnapshot);
    });

    it('sends the new service name and price in the team and customer notifications', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          serviceId: 'service-massage-1',
        }),
      );

      const [, teamPayload] = teamNotificationAdd.mock.calls[0] as [
        string,
        BookingTeamNotificationJobData,
      ];
      expect(teamPayload.booking.serviceTitle).toBe('Deep Tissue Massage');
      expect(teamPayload.previous?.serviceTitle).toBe('Haircut');

      const [, customerPayload] = customerNotificationAdd.mock.calls[0] as [
        string,
        BookingCustomerNotificationJobData,
      ];
      expect(customerPayload.booking.serviceTitle).toBe('Deep Tissue Massage');
      expect(customerPayload.booking.price).toBe(90);
      expect(customerPayload.previous?.serviceTitle).toBe('Haircut');
      expect(customerPayload.previous?.price).toBe(25);
    });

    it('keeps the snapshot and does not load the service when the service is unchanged', async () => {
      const findServiceSpy = jest.spyOn(serviceRepository, 'findById');
      const before = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          serviceId: 'service-haircut-1',
        }),
      );

      expect(findServiceSpy).not.toHaveBeenCalled();
      expect(result.ok && result.value.serviceSnapshot).toEqual(
        before?.serviceSnapshot,
      );
    });

    it.each([
      ['does not exist', 'service-does-not-exist'],
      ['belongs to another business', 'service-business-2-1'],
      ['was deleted', 'service-deleted-1'],
    ])(
      'returns ServiceNotFoundError and saves nothing when the new service %s',
      async (_, serviceId) => {
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(
          buildCommand({ bookingId: 'booking-1', serviceId }),
        );

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as ServiceNotFoundError;
          expect(error.kind).toBe('service_not_found');
          expect(error.value).toBe(serviceId);
        }
        expect(updateSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
        expect(customerNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it('propagates an InfrastructureError from loading the new service', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB down',
        cause: new Error('DB down'),
        timestamp: new Date(),
      };
      jest
        .spyOn(serviceRepository, 'findById')
        .mockResolvedValueOnce(err(infraError));
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          serviceId: 'service-massage-1',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toBe(infraError);
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('price and duration', () => {
    it('saves a new price, keeping the title, color and duration, and emails nobody', async () => {
      const before = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: before!.bookingStartTime,
          bookingEndTime: before!.bookingEndTime,
          customerId: before!.customerId,
          status: before!.status,
          notes: before!.notes,
          cost: 3500,
        }),
      );

      expect(result.ok && result.value.serviceSnapshot).toEqual({
        ...before!.serviceSnapshot,
        cost: 3500,
      });
      const persisted = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1');
      expect(persisted?.serviceSnapshot.cost).toBe(3500);
      expect(teamNotificationAdd).not.toHaveBeenCalled();
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('applies a price override on top of the new service when the service changes', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          serviceId: 'service-massage-1',
          cost: 7000,
        }),
      );

      expect(result.ok && result.value.serviceSnapshot).toEqual({
        title: 'Deep Tissue Massage',
        durationInMins: 30,
        cost: 7000,
        colorCode: '#2A9D8F',
      });
    });

    it('takes the duration from the new times when the booking is made longer', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-11T09:00:00.000Z',
          bookingEndTime: '2024-08-11T10:30:00.000Z',
        }),
      );

      expect(result.ok && result.value.serviceSnapshot.durationInMins).toBe(90);
    });

    it('still emails when the price changes together with the time', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
          cost: 3500,
        }),
      );

      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
    });
  });

  describe('customer notifications', () => {
    function customerJob(): BookingCustomerNotificationJobData {
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      const [jobName, payload] = customerNotificationAdd.mock.calls[0] as [
        string,
        BookingCustomerNotificationJobData,
      ];
      expect(jobName).toBe('booking_updated');
      return payload;
    }

    it('enqueues booking_updated with the new and previous details when the time changes', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
        }),
      );

      expect(result.ok).toBe(true);
      const payload = customerJob();
      expect(payload.event).toBe('booking_updated');
      expect(payload.businessId).toBe('business-1');
      expect(payload.recipient).toBeUndefined();
      expect(payload.booking).toMatchObject({
        bookingRef: 'BK0000001',
        bookingStartTime: '2024-08-14T13:00:00.000Z',
        customerId: 'customer-1',
      });
      expect(payload.previous).toMatchObject({
        bookingRef: 'BK0000001',
        bookingStartTime: '2024-08-10T09:00:00.000Z',
      });
    });

    it('enqueues booking_updated when the team member changes', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-10T09:00:00.000Z',
          bookingEndTime: '2024-08-10T09:30:00.000Z',
          userId: 'user-admin-1',
        }),
      );

      const payload = customerJob();
      expect(payload.booking.userId).toBe('user-admin-1');
      expect(payload.previous?.userId).toBe('user-standard-1');
    });

    it('does not enqueue when only the status and notes change', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-10T09:00:00.000Z',
          bookingEndTime: '2024-08-10T09:30:00.000Z',
          status: 'completed',
          notes: 'Bring a towel',
        }),
      );

      expect(result.ok).toBe(true);
      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not enqueue when the booking moves to another customer', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
          customerId: 'customer-2',
        }),
      );

      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not enqueue when the edit is rejected', async () => {
      await useCase.execute(buildCommand({ bookingId: 'does-not-exist' }));
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not enqueue when the caller opts out with notifyCustomer: false, but still saves and tells the team', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
          notifyCustomer: false,
        }),
      );

      expect(result.ok).toBe(true);
      expect(result.ok && result.value.bookingStartTime).toBe(
        '2024-08-14T13:00:00.000Z',
      );
      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('enqueues when notifyCustomer is true', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
          notifyCustomer: true,
        }),
      );

      expect(customerJob().event).toBe('booking_updated');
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
      'returns CustomerNotFoundError and saves nothing when the new customer %s',
      async (_, customerId) => {
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(buildCommand({ customerId }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as CustomerNotFoundError;
          expect(error.kind).toBe('customer_not_found');
          expect(error.value).toBe(customerId);
        }
        expect(updateSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['belongs to another business', 'user-business-owner-2'],
      ['does not exist', 'user-missing'],
    ])(
      'returns UserNotFoundError and saves nothing when the new team member %s',
      async (_, userId) => {
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(buildCommand({ userId }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          const error = result.error as UserNotFoundError;
          expect(error.kind).toBe('user_not_found');
          expect(error.value).toBe(userId);
        }
        expect(updateSpy).not.toHaveBeenCalled();
      },
    );

    it('does not check the customer or team member when neither changes', async () => {
      const customerSpy = jest.spyOn(
        businessRepository,
        'doesCustomerBelongToBusiness',
      );
      const teamMemberSpy = jest.spyOn(
        businessRepository,
        'doesTeamMemberBelongToBusiness',
      );

      const result = await useCase.execute(
        buildCommand({ notes: 'Bring the form' }),
      );

      expect(result.ok).toBe(true);
      expect(customerSpy).not.toHaveBeenCalled();
      expect(teamMemberSpy).not.toHaveBeenCalled();
    });

    it('still edits a booking whose customer has since been deleted', async () => {
      jest
        .spyOn(businessRepository, 'doesCustomerBelongToBusiness')
        .mockResolvedValue({ ok: true, value: false });

      const result = await useCase.execute(
        buildCommand({ notes: 'Bring the form' }),
      );

      expect(result.ok).toBe(true);
    });

    it('propagates an InfrastructureError from checking the new customer', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'db down',
        timestamp: new Date(),
        cause: new Error('db down'),
      };
      jest
        .spyOn(businessRepository, 'doesCustomerBelongToBusiness')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(
        buildCommand({ customerId: 'customer-2' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(infraError);
    });
  });

  describe('status', () => {
    const AT_ITS_TIME = {
      bookingId: 'booking-1',
      bookingStartTime: '2024-08-10T09:00:00.000Z',
      bookingEndTime: '2024-08-10T09:30:00.000Z',
    }; // booking-1 as it is: user-standard-1, customer-1
    const ON_BOOKING_2 = {
      bookingStartTime: '2024-08-12T14:00:00.000Z',
      bookingEndTime: '2024-08-12T15:00:00.000Z',
    }; // where user-standard-1 has booking-2

    it('keeps the status when the command leaves it out', async () => {
      await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed' }),
      );

      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, notes: 'Bring a towel' }),
      );

      expect(result.ok && result.value.status).toBe('confirmed');
    });

    it('announces a cancellation to the team and the customer, and keeps the booking', async () => {
      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'cancelled' }),
      );

      expect(result.ok && result.value.status).toBe('cancelled');
      const stored = await repository.findById('booking-1');
      expect(stored.ok && stored.value?.status).toBe('cancelled');

      expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
      expect(teamNotificationAdd).toHaveBeenCalledWith(
        'booking_cancelled',
        expect.objectContaining({
          event: 'booking_cancelled',
          actorUserId: 'user-standard-1',
        }),
      );
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).toHaveBeenCalledWith(
        'booking_cancelled',
        expect.objectContaining({
          event: 'booking_cancelled',
          businessId: 'business-1',
          actor: 'team',
          booking: expect.objectContaining({
            bookingRef: 'BK0000001',
            customerId: 'customer-1',
          }) as unknown,
        }),
      );
    });

    it('records the team member who cancelled, and forgets them when the booking is active again', async () => {
      const cancelled = await useCase.execute(
        buildCommand({
          ...AT_ITS_TIME,
          status: 'cancelled',
          updatedBy: 'user-owner-1',
        }),
      );

      expect(cancelled.ok && cancelled.value.cancelledBy).toBe('team');
      expect(cancelled.ok && cancelled.value.cancelledByUserId).toBe(
        'user-owner-1',
      );
      const stored = await repository.findById('booking-1');
      expect(stored.ok && stored.value?.cancelledAt).toBeInstanceOf(Date);

      const active = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed' }),
      );

      expect(active.ok && active.value.cancelledBy).toBeNull();
      expect(active.ok && active.value.cancelledAt).toBeNull();
    });

    it('does not email the customer about a cancellation when notifyCustomer is false', async () => {
      await useCase.execute(
        buildCommand({
          ...AT_ITS_TIME,
          status: 'cancelled',
          notifyCustomer: false,
        }),
      );

      expect(teamNotificationAdd).toHaveBeenCalledWith(
        'booking_cancelled',
        expect.anything(),
      );
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not announce the cancellation again on a later edit', async () => {
      await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'cancelled' }),
      );
      teamNotificationAdd.mockClear();
      customerNotificationAdd.mockClear();

      await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-14T13:00:00.000Z',
          bookingEndTime: '2024-08-14T13:30:00.000Z',
        }),
      );

      expect(teamNotificationAdd).toHaveBeenCalledWith(
        'booking_updated',
        expect.anything(),
      );
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('tells only the team about a no-show', async () => {
      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'no_show' }),
      );

      expect(result.ok).toBe(true);
      expect(teamNotificationAdd).toHaveBeenCalledWith(
        'booking_updated',
        expect.anything(),
      );
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it.each(['cancelled', 'no_show'] as const)(
      'frees the time of a %s booking for another booking',
      async (status) => {
        await useCase.execute(
          buildCommand({
            bookingId: 'booking-2',
            ...ON_BOOKING_2,
            customerId: 'customer-2',
            status,
          }),
        );

        const moved = await useCase.execute(
          buildCommand({ bookingId: 'booking-1', ...ON_BOOKING_2 }),
        );

        expect(moved.ok).toBe(true);
      },
    );

    it('moves a cancelled booking onto a taken time without a conflict or availability check', async () => {
      availability.reasons = ['time_off'];
      const conflictSpy = jest.spyOn(repository, 'hasConflict');

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          ...ON_BOOKING_2,
          status: 'cancelled',
        }),
      );

      expect(result.ok).toBe(true);
      expect(conflictSpy).not.toHaveBeenCalled();
    });

    it('refuses to make a cancelled booking active again when its time was taken meanwhile', async () => {
      await useCase.execute(
        buildCommand({
          bookingId: 'booking-2',
          ...ON_BOOKING_2,
          customerId: 'customer-2',
          status: 'cancelled',
        }),
      );
      await useCase.execute(
        buildCommand({ bookingId: 'booking-1', ...ON_BOOKING_2 }),
      );

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-2',
          ...ON_BOOKING_2,
          customerId: 'customer-2',
          status: 'confirmed',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('booking_conflict');
      const stored = await repository.findById('booking-2');
      expect(stored.ok && stored.value?.status).toBe('cancelled');
    });

    it('confirms a cancelled booking to the customer when it is confirmed again', async () => {
      await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'cancelled' }),
      );
      customerNotificationAdd.mockClear();

      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed' }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).toHaveBeenCalledWith(
        'booking_created',
        expect.objectContaining({ event: 'booking_created' }),
      );
    });

    it('confirms a pending booking to the customer when it is confirmed', async () => {
      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed' }),
      ); // booking-1 is pending

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).toHaveBeenCalledWith(
        'booking_created',
        expect.objectContaining({ event: 'booking_created' }),
      );
    });

    it('sends one confirmation, not a change, when a pending booking is confirmed and moved', async () => {
      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: '2024-08-10T11:00:00.000Z',
          bookingEndTime: '2024-08-10T11:30:00.000Z',
          status: 'confirmed',
        }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
      expect(customerNotificationAdd).toHaveBeenCalledWith(
        'booking_created',
        expect.objectContaining({ event: 'booking_created' }),
      );
    });

    it('does not confirm again when a confirmed booking is saved as confirmed', async () => {
      await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed' }),
      );
      customerNotificationAdd.mockClear();

      const result = await useCase.execute(
        buildCommand({ ...AT_ITS_TIME, status: 'confirmed', notes: 'Again' }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    it('does not confirm to the customer when notifyCustomer is false', async () => {
      const result = await useCase.execute(
        buildCommand({
          ...AT_ITS_TIME,
          status: 'confirmed',
          notifyCustomer: false,
        }),
      );

      expect(result.ok).toBe(true);
      expect(customerNotificationAdd).not.toHaveBeenCalled();
    });

    describe('before the booking has started', () => {
      const TOMORROW = {
        bookingId: 'booking-1',
        bookingStartTime: new Date(Date.now() + 86_400_000).toISOString(),
        bookingEndTime: new Date(Date.now() + 88_200_000).toISOString(),
      };

      it.each(['completed', 'no_show'] as const)(
        'refuses %s and changes nothing',
        async (status) => {
          const result = await useCase.execute(
            buildCommand({ ...TOMORROW, status }),
          );

          expect(result.ok).toBe(false);
          if (!result.ok)
            expect(result.error).toMatchObject({
              kind: 'booking_status_not_allowed',
              status,
            });
          const stored = await repository.findById('booking-1');
          expect(stored.ok && stored.value?.status).toBe('pending');
          expect(teamNotificationAdd).not.toHaveBeenCalled();
        },
      );

      it.each(['pending', 'confirmed', 'cancelled'] as const)(
        'allows %s',
        async (status) => {
          const result = await useCase.execute(
            buildCommand({ ...TOMORROW, status }),
          );

          expect(result.ok).toBe(true);
        },
      );
    });

    it.each(['completed', 'no_show'] as const)(
      'allows %s once the booking has started',
      async (status) => {
        const result = await useCase.execute(
          buildCommand({ ...AT_ITS_TIME, status }),
        );

        expect(result.ok && result.value.status).toBe(status);
      },
    );
  });

  describe('times', () => {
    it.each([
      [
        'ends before it starts',
        '2024-08-11T10:00:00.000Z',
        '2024-08-11T09:00:00.000Z',
      ],
      [
        'lasts longer than a day',
        '2024-08-11T09:00:00.000Z',
        '2024-09-10T09:00:00.000Z',
      ],
      [
        'starts in the year 9999',
        '9999-01-01T09:00:00.000Z',
        '9999-01-01T10:00:00.000Z',
      ],
    ])(
      'returns a ValidationError and saves nothing when the booking %s',
      async (_, bookingStartTime, bookingEndTime) => {
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(
          buildCommand({
            bookingId: 'booking-1',
            bookingStartTime,
            bookingEndTime,
          }),
        );

        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.kind).toBe('validation');
        expect(updateSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it('does not check times that stay the same', async () => {
      const before = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1')!;
      const index = BOOKING_TEST_DATA.indexOf(before);
      const endBeforeStart = before.update({
        bookingStartTime: before.bookingStartTime,
        bookingEndTime: '2024-08-10T08:00:00.000Z',
        serviceId: before.serviceId,
        customerId: before.customerId,
        userId: before.userId!,
        updatedBy: 'seed',
      }); // saved before the check existed
      BOOKING_TEST_DATA[index] = endBeforeStart;

      const result = await useCase.execute(
        buildCommand({
          bookingId: 'booking-1',
          bookingStartTime: endBeforeStart.bookingStartTime,
          bookingEndTime: endBeforeStart.bookingEndTime,
          notes: 'Still editable',
        }),
      );

      expect(result.ok).toBe(true);
    });
  });
});
