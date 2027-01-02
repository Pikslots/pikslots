import { Test, TestingModule } from '@nestjs/testing';
import {
  Class,
  ClassNotFoundError,
  ClassSession,
  err,
  HasUpcomingBookingsError,
  IBookingRepository,
  IClassRepository,
  InfrastructureError,
  UnauthorizedError,
} from '@pikslots/domain';
import { CLASS_TEST_DATA } from '../repository/class.test.data';
import { DeleteClassUseCaseImpl } from './delete.class.usecase.impl';
import { ClassRepositoryTestImpl } from '../repository/class.repository.fake.impl';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';
import { SecurityContext } from '../../../shared/security/context/security.context';

const HOUR = 60 * 60 * 1000;

/** A session of class-yoga-1 ending `endsInHours` from now (negative for the past). */
function yogaSession(
  endsInHours: number,
  guestCustomerIds: string[],
  label: string | null = null,
) {
  const end = Date.now() + endsInHours * HOUR;
  const result = ClassSession.create({
    id: 'class-session-delete-class-test',
    sessionRef: 'CS0000099',
    businessId: 'business-1',
    classId: 'class-yoga-1',
    userId: 'user-standard-1',
    title: 'Morning Yoga Flow',
    colorCode: '#0d9488',
    cost: 20,
    durationInMins: 60,
    seats: 3,
    startTime: new Date(end - HOUR).toISOString(),
    endTime: new Date(end).toISOString(),
    guestCustomerIds,
    label,
    createdBy: 'user-business-owner-1',
  });
  if (!result.ok) throw new Error('invalid class session');
  return result.value;
}

describe('DeleteClassUseCaseImpl', () => {
  let useCase: DeleteClassUseCaseImpl;
  let repository: ClassRepositoryTestImpl;
  let securityContext: SecurityContext;
  let bookingRepository: BookingRepositoryTestImpl;
  let originalData: Class[];
  const originalSessions = [...CLASS_SESSION_TEST_DATA];

  beforeEach(async () => {
    // Snapshot once, restore before every test so delete() in one test
    // can't remove fixtures that a later test still relies on.
    if (!originalData) originalData = [...CLASS_TEST_DATA];
    CLASS_TEST_DATA.length = 0;
    CLASS_TEST_DATA.push(...originalData);
    CLASS_SESSION_TEST_DATA.length = 0;

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteClassUseCaseImpl,
        { provide: IClassRepository, useClass: ClassRepositoryTestImpl },
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(DeleteClassUseCaseImpl);
    repository = moduleRef.get(IClassRepository);
    bookingRepository = moduleRef.get(IBookingRepository);
  });

  afterAll(() => {
    CLASS_SESSION_TEST_DATA.length = 0;
    CLASS_SESSION_TEST_DATA.push(...originalSessions);
  });

  describe('not found', () => {
    it('returns class_not_found when the class does not exist', async () => {
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('non-existent-class');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as ClassNotFoundError).kind).toBe(
          'class_not_found',
        );
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });
  });

  describe('authorization', () => {
    it('allows a Platform Owner to delete any class', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-999', // different business, shouldn't matter
      });

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(true);
    });

    it('allows a Business Owner to delete a class within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute('class-pilates-1');

      expect(result.ok).toBe(true);
    });

    it('allows an Admin to delete a class within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });

      const result = await useCase.execute('class-hiit-1');

      expect(result.ok).toBe(true);
    });

    it('denies a Business Owner acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-business-2-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('denies an Admin acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-business-2-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    // canDeleteClass has no allowance for Enhanced/Standard at all --
    // unlike Customer, there's no "same business" path for these roles.
    it('denies an Enhanced user even within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-1',
      });
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('denies a Standard user even within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });
  });

  describe('upcoming sessions', () => {
    it('refuses while a session with guests has not ended', async () => {
      CLASS_SESSION_TEST_DATA.push(yogaSession(24, ['customer-1']));
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const error = result.error as HasUpcomingBookingsError;
        expect(error.kind).toBe('has_upcoming_bookings');
        expect(error.upcomingBookings).toBe(0);
        expect(error.upcomingClassSessions).toBe(1);
        expect(error.message).toBe(
          'This class has 1 upcoming class session. Cancel them, then try again.',
        );
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('deletes when the upcoming session has no guests', async () => {
      CLASS_SESSION_TEST_DATA.push(yogaSession(24, []));

      expect((await useCase.execute('class-yoga-1')).ok).toBe(true);
    });

    it('deletes when the session with guests has ended', async () => {
      CLASS_SESSION_TEST_DATA.push(yogaSession(-1, ['customer-1']));

      expect((await useCase.execute('class-yoga-1')).ok).toBe(true);
    });

    it('deletes when the upcoming session is cancelled', async () => {
      CLASS_SESSION_TEST_DATA.push(
        yogaSession(24, ['customer-1'], 'Cancelled'),
      );

      expect((await useCase.execute('class-yoga-1')).ok).toBe(true);
    });

    it("isn't blocked by another class's session", async () => {
      CLASS_SESSION_TEST_DATA.push(yogaSession(24, ['customer-1']));

      expect((await useCase.execute('class-pilates-1')).ok).toBe(true);
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from countUpcoming', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(bookingRepository, 'countUpcoming')
        .mockResolvedValueOnce(err(infraError));
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-yoga-1');

      expect(result).toEqual(err(infraError));
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from findById', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(err(infraError));
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    // Unlike DeleteBreakUseCaseImpl, this use case DOES check the result of
    // delete() and correctly propagates a failure, rather than swallowing it.
    it('propagates an InfrastructureError from delete', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to delete class',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'delete').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates a ClassNotFoundError raised by delete itself', async () => {
      const notFoundError: ClassNotFoundError = {
        kind: 'class_not_found',
        by: 'id',
        value: 'class-yoga-1',
        message: 'Class not found',
        timestamp: new Date(),
      };
      jest
        .spyOn(repository, 'delete')
        .mockResolvedValueOnce(err(notFoundError));

      const result = await useCase.execute('class-yoga-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as ClassNotFoundError).kind).toBe(
          'class_not_found',
        );
      }
    });
  });

  describe('successful deletion', () => {
    it('deletes the class and returns ok(undefined)', async () => {
      const deleteSpy = jest.spyOn(repository, 'delete');

      const result = await useCase.execute('class-pilates-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBeUndefined();
      }
      expect(deleteSpy).toHaveBeenCalledWith('class-pilates-1');

      const persisted = CLASS_TEST_DATA.find((c) => c.id === 'class-pilates-1');
      expect(persisted).toBeUndefined();
    });
  });
});
