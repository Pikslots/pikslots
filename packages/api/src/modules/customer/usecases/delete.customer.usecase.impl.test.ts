import { Test, TestingModule } from '@nestjs/testing';
import {
  Booking,
  BookingProps,
  ClassSession,
  ClassSessionProps,
  Customer,
  CustomerNotFoundError,
  DeleteCustomerCommand,
  err,
  HasUpcomingBookingsError,
  IBookingRepository,
  ICustomerRepository,
  InfrastructureError,
  UnauthorizedError,
} from '@pikslots/domain';
import { CUSTOMER_TEST_DATA } from '../repository/customer.test.data';
import { DeleteCustomerUseCaseImpl } from './delete.customer.usecase.impl';
import { CustomerRepositoryTestImpl } from '../repository/customer.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';

const HOUR = 60 * 60 * 1000;
const inHours = (hours: number): string =>
  new Date(Date.now() + hours * HOUR).toISOString();

function bookingFor(customerId: string, props: Partial<BookingProps> = {}) {
  return Booking.reconstitute({
    ...BOOKING_TEST_DATA[0].toProps(),
    id: `booking-for-${customerId}`,
    customerId,
    bookingStartTime: inHours(1),
    bookingEndTime: inHours(2),
    ...props,
  });
}

function sessionWithGuest(
  customerId: string,
  props: Partial<ClassSessionProps> = {},
) {
  return ClassSession.reconstitute({
    ...CLASS_SESSION_TEST_DATA[0].toProps(),
    id: `session-with-${customerId}`,
    guestCustomerIds: [customerId],
    startTime: inHours(1),
    endTime: inHours(2),
    ...props,
  });
}

function buildCommand(
  overrides: Partial<DeleteCustomerCommand> = {},
): DeleteCustomerCommand {
  return {
    id: 'customer-1',
    deletedBy: 'user-business-owner-1',
    ...overrides,
  };
}

describe('DeleteCustomerUseCaseImpl', () => {
  let useCase: DeleteCustomerUseCaseImpl;
  let repository: CustomerRepositoryTestImpl;
  let securityContext: SecurityContext;
  let originalData: Customer[];
  let originalBookings: Booking[];
  let originalSessions: ClassSession[];

  beforeEach(async () => {
    // Snapshot once, restore before every test so update() in one test
    // can't leave fixtures soft-deleted for a later test.
    if (!originalData) originalData = [...CUSTOMER_TEST_DATA];
    CUSTOMER_TEST_DATA.length = 0;
    CUSTOMER_TEST_DATA.push(...originalData);
    if (!originalBookings) originalBookings = [...BOOKING_TEST_DATA];
    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...originalBookings);
    if (!originalSessions) originalSessions = [...CLASS_SESSION_TEST_DATA];
    CLASS_SESSION_TEST_DATA.length = 0;
    CLASS_SESSION_TEST_DATA.push(...originalSessions);

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteCustomerUseCaseImpl,
        {
          provide: ICustomerRepository,
          useClass: CustomerRepositoryTestImpl,
        },
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(DeleteCustomerUseCaseImpl);
    repository = moduleRef.get(ICustomerRepository);
  });

  describe('not found', () => {
    it('returns customer_not_found when the customer does not exist', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'non-existent-customer' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as CustomerNotFoundError).kind).toBe(
          'customer_not_found',
        );
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('authorization', () => {
    it('allows a Platform Owner to delete any customer', async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: 'business-999', // different business, shouldn't matter
      });

      const result = await useCase.execute(
        buildCommand({ id: 'customer-business-2-1' }),
      );

      expect(result.ok).toBe(true);
    });

    it('allows a Business Owner to delete a customer within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(true);
    });

    it('allows an Admin to delete a customer within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });

      const result = await useCase.execute(buildCommand({ id: 'customer-2' }));

      expect(result.ok).toBe(true);
    });

    it('denies a Business Owner acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'customer-business-2-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('denies an Admin acting outside their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-admin-1',
        role: 'Admin',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'customer-business-2-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('denies a Standard user even within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('denies an Enhanced user even within their own business', async () => {
      Object.assign(securityContext, {
        userId: 'user-enhanced-1',
        role: 'Enhanced',
        businessId: 'business-1',
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'customer-2' }));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
      }
      expect(updateSpy).not.toHaveBeenCalled();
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

    it('propagates an InfrastructureError from update', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to update customer',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates a CustomerNotFoundError raised by update itself', async () => {
      const notFoundError: CustomerNotFoundError = {
        kind: 'customer_not_found',
        by: 'id',
        value: 'customer-1',
        message: 'Customer not found',
        timestamp: new Date(),
      };
      jest
        .spyOn(repository, 'update')
        .mockResolvedValueOnce(err(notFoundError));

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as CustomerNotFoundError).kind).toBe(
          'customer_not_found',
        );
      }
    });
  });

  describe('upcoming bookings', () => {
    const blockedWith = async (bookings: number, classSessions: number) => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const error = result.error as HasUpcomingBookingsError;
        expect(error.kind).toBe('has_upcoming_bookings');
        expect(error.upcomingBookings).toBe(bookings);
        expect(error.upcomingClassSessions).toBe(classSessions);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    };

    it('refuses while the customer has a booking that has not ended', async () => {
      BOOKING_TEST_DATA.push(bookingFor('customer-1'));

      await blockedWith(1, 0);
    });

    it('refuses while the customer has a seat on an upcoming class session', async () => {
      CLASS_SESSION_TEST_DATA.push(sessionWithGuest('customer-1'));

      await blockedWith(0, 1);
    });

    it('counts both bookings and class seats', async () => {
      BOOKING_TEST_DATA.push(bookingFor('customer-1'));
      CLASS_SESSION_TEST_DATA.push(sessionWithGuest('customer-1'));

      await blockedWith(1, 1);
    });

    it('deletes when the upcoming booking is cancelled', async () => {
      BOOKING_TEST_DATA.push(bookingFor('customer-1', { status: 'cancelled' }));

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(true);
    });

    it('deletes when the class session has already ended', async () => {
      CLASS_SESSION_TEST_DATA.push(
        sessionWithGuest('customer-1', {
          startTime: inHours(-2),
          endTime: inHours(-1),
        }),
      );

      const result = await useCase.execute(buildCommand({ id: 'customer-1' }));

      expect(result.ok).toBe(true);
    });
  });

  describe('successful deletion', () => {
    it('soft-deletes the customer and returns ok(undefined)', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'customer-1', deletedBy: 'user-business-owner-1' }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toBeUndefined();
      }
      expect(updateSpy).toHaveBeenCalledTimes(1);

      const [savedArg] = updateSpy.mock.calls[0];
      expect(savedArg.id).toBe('customer-1');
      expect(savedArg.isDeleted).toBe(true);
      expect(savedArg.deletedBy).toBe('user-business-owner-1');

      // Persisted into the fake data store
      const persisted = CUSTOMER_TEST_DATA.find((c) => c.id === 'customer-1');
      expect(persisted?.isDeleted).toBe(true);
    });

    it('a subsequent lookup no longer finds the deleted customer', async () => {
      await useCase.execute(
        buildCommand({ id: 'customer-1', deletedBy: 'user-business-owner-1' }),
      );

      const found = await repository.findById('customer-1');
      expect(found.ok).toBe(true);
      if (found.ok) {
        expect(found.value).toBeNull();
      }
    });
  });
});
