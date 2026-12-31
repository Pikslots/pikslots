import { ok } from '@pikslots/domain';
import { IBookingPayments } from '../../payment-transactions/services/booking.payments.port';
import { getQueueToken } from '@nestjs/bullmq';
import type {
  BookingCustomerNotificationJobData,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { Test, TestingModule } from '@nestjs/testing';
import {
  BookingConflictError,
  CustomerAlreadyExistsError,
  err,
  IBusinessRepository,
  IBookingRepository,
  ICustomerRepository,
  InfrastructureError,
  IServiceRepository,
  IServiceUserAssignmentRepository,
  User,
  type UserProps,
  IUserRepository,
  type CustomContactField,
  type InvalidCustomFieldAnswerError,
  type MissingRequiredContactFieldError,
  type OnlineBookingDisabledError,
  type RegisterPublicBookingCommand,
  ServiceNotFoundError,
  type TermsNotAcceptedError,
  UnauthorizedError,
} from '@pikslots/domain';
import { RegisterPublicBookingUseCaseImpl } from './register.public.booking.usecase.impl';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { BUSINESS_TEST_DATA } from '../../business/repository/business.fake.data';
import {
  withCustomContactFields,
  withTermsAcceptanceRequired,
} from '../../business/repository/business.test.helpers';
import { CustomerRepositoryTestImpl } from '../../customer/repository/customer.repository.fake.impl';
import { CUSTOMER_TEST_DATA } from '../../customer/repository/customer.test.data';
import { ServiceRepositoryTestImpl } from '../../service/repository/service.repository.fake.impl';
import { SERVICE_TEST_DATA } from '../../service/repository/service.test.data';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../../user/repository/user.test.data';
import { TeamMemberSlotsService } from '../../user/services/team.member.slots.service';
import { TeamMemberSlotsFake } from '../../user/services/team.member.slots.service.fake';

jest.mock('uuid', () => ({
  v7: () => 'mock-generated-id',
}));

const PREFERRED_STYLIST: CustomContactField = {
  label: 'Preferred stylist',
  enabled: true,
  required: false,
  type: 'text',
};

function setCustomFields(fields: CustomContactField[]) {
  const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
  BUSINESS_TEST_DATA[index] = withCustomContactFields(
    BUSINESS_TEST_DATA[index],
    fields,
  );
}

function buildCommand(
  overrides: Partial<RegisterPublicBookingCommand> = {},
): RegisterPublicBookingCommand {
  return {
    businessId: 'business-1',
    serviceId: 'service-haircut-1',
    userId: 'user-standard-1',
    bookingStartTime: '2026-06-16T15:00:00.000Z',
    contact: {
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane.doe@example.com',
      phone: '+1-555-9999',
      address: '123 Main St',
      customFields: { 'Preferred stylist': 'Any' },
    },
    termsAccepted: true,
    ...overrides,
  };
}

const TEST_NOW = '2026-06-15T09:00:00.000Z';

describe('RegisterPublicBookingUseCaseImpl', () => {
  let teamNotificationAdd: jest.Mock;
  let useCase: RegisterPublicBookingUseCaseImpl;
  let bookingRepository: BookingRepositoryTestImpl;
  let customerRepository: CustomerRepositoryTestImpl;
  let customerNotificationAdd: jest.Mock;
  let originalBookings: typeof BOOKING_TEST_DATA;
  let originalCustomers: typeof CUSTOMER_TEST_DATA;
  let originalServices: typeof SERVICE_TEST_DATA;
  let originalUsers: typeof USER_TEST_DATA;
  let originalBusinesses: typeof BUSINESS_TEST_DATA;
  let slots: TeamMemberSlotsFake;
  let assigned: jest.Mock; // whether the team member offers the service

  beforeEach(async () => {
    if (!originalBookings) originalBookings = [...BOOKING_TEST_DATA];
    if (!originalCustomers) originalCustomers = [...CUSTOMER_TEST_DATA];
    if (!originalServices) originalServices = [...SERVICE_TEST_DATA];
    if (!originalUsers) originalUsers = [...USER_TEST_DATA];
    if (!originalBusinesses) originalBusinesses = [...BUSINESS_TEST_DATA];

    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...originalBookings);
    CUSTOMER_TEST_DATA.length = 0;
    CUSTOMER_TEST_DATA.push(...originalCustomers);
    SERVICE_TEST_DATA.length = 0;
    SERVICE_TEST_DATA.push(...originalServices);
    USER_TEST_DATA.length = 0;
    USER_TEST_DATA.push(...originalUsers);
    BUSINESS_TEST_DATA.length = 0;
    BUSINESS_TEST_DATA.push(...originalBusinesses);
    setCustomFields([PREFERRED_STYLIST]);

    // The default slot (2026-06-16 15:00 UTC) must be after now plus the lead
    // time and inside the 10-day scheduling window, so fix "now" before it.
    jest.spyOn(Date, 'now').mockReturnValue(new Date(TEST_NOW).getTime());

    customerNotificationAdd = jest.fn().mockResolvedValue(undefined);

    teamNotificationAdd = jest.fn().mockResolvedValue(undefined);

    assigned = jest.fn().mockResolvedValue(ok(true));

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        RegisterPublicBookingUseCaseImpl,
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        { provide: IServiceRepository, useClass: ServiceRepositoryTestImpl },
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        {
          provide: IServiceUserAssignmentRepository,
          useValue: { existsByServiceAndUser: assigned },
        },
        {
          provide: TeamMemberSlotsService,
          useClass: TeamMemberSlotsFake,
        },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        {
          provide: getQueueToken(BOOKING_TEAM_NOTIFICATION_QUEUE),
          useValue: { add: teamNotificationAdd },
        },
        {
          provide: getQueueToken(BOOKING_CUSTOMER_NOTIFICATION_QUEUE),
          useValue: { add: customerNotificationAdd },
        },
        {
          provide: IBookingPayments,
          // no online payments here; the payment flow has its own tests
          useValue: {
            plan: () => Promise.resolve(ok({ pay: false, required: false })),
            markAwaitingPayment: () => Promise.resolve(ok(undefined)),
            start: () => Promise.resolve(ok(null)),
          },
        },
      ],
    }).compile();

    useCase = moduleRef.get(RegisterPublicBookingUseCaseImpl);
    bookingRepository = moduleRef.get(IBookingRepository);
    slots = moduleRef.get(TeamMemberSlotsService);
    customerRepository = moduleRef.get(ICustomerRepository);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('registers a booking, creates a customer, and persists the service snapshot', async () => {
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { booking } = result.value;
    expect(booking.bookingId).toMatch(/^BK[A-Z0-9]+$/);
    expect(booking.businessId).toBe('business-1');
    expect(booking.serviceId).toBe('service-haircut-1');
    expect(booking.userId).toBe('user-standard-1');
    expect(booking.createdBy).toBe(booking.customerId);
    expect(booking.serviceSnapshot).toEqual({
      title: 'Haircut & Style',
      durationInMins: 45,
      cost: 40,
      colorCode: '#F4A261',
    });
    expect(booking.notes).toBeNull();

    const created = await customerRepository.findByEmailAndPhone(
      'business-1',
      'jane.doe@example.com',
      '+1-555-9999',
    );
    expect(created.ok && created.value).toBeTruthy();
    expect(created.ok && created.value?.name).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
    });
    // The answers belong to the booking, not the customer.
    expect(created.ok && created.value?.additionalFields).toBeNull();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0][0].customFieldAnswers).toEqual([
      { label: 'Preferred stylist', type: 'text', value: 'Any' },
    ]);
  });

  it('books for the existing customer when email and phone are both theirs, however they are typed', async () => {
    const before = CUSTOMER_TEST_DATA.length;
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'alice',
          lastName: 'WALKER',
          email: ' Alice.Walker@Example.com ',
          phone: '+1 (555) 0101',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.customerId).toBe('customer-1');
    expect(CUSTOMER_TEST_DATA.length).toBe(before);
    // The saved name stays as it was.
    expect(CUSTOMER_TEST_DATA[0].name).toEqual({
      firstName: 'Alice',
      lastName: 'Walker',
    });
  });

  it('makes a new customer for a known email with another phone', async () => {
    const before = CUSTOMER_TEST_DATA.length;
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Alice',
          lastName: 'Walker',
          email: 'ALICE.WALKER@example.com',
          phone: '+1-555-2222',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.customerId).toBe('mock-generated-id');
    expect(CUSTOMER_TEST_DATA.length).toBe(before + 1);
    expect(CUSTOMER_TEST_DATA[before].email).toBe('alice.walker@example.com');
  });

  it('makes a new customer for a family member who shares a phone', async () => {
    const before = CUSTOMER_TEST_DATA.length;
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Ben',
          lastName: 'Walker',
          email: 'ben.walker@example.com',
          phone: '+1-555-0101',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.customerId).toBe('mock-generated-id');
    expect(CUSTOMER_TEST_DATA.length).toBe(before + 1);
  });

  it("saves a returning customer's answers on the new booking and leaves the customer as it was", async () => {
    const before = CUSTOMER_TEST_DATA.length;
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Alice',
          lastName: 'Walker',
          email: 'alice.walker@example.com',
          phone: '+1-555-0101',
          address: null,
          customFields: { 'Preferred stylist': 'Bob', 'Hair length': 'Long' },
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.customerId).toBe('customer-1');
    expect(CUSTOMER_TEST_DATA.length).toBe(before);

    const updated = await customerRepository.findByEmailAndPhone(
      'business-1',
      'alice.walker@example.com',
      '+1-555-0101',
    );
    expect(updated.ok && updated.value?.additionalFields).toEqual({
      'Preferred stylist': 'Any',
    });
    // Only "Preferred stylist" is a field of business-1, so "Hair length" is dropped.
    expect(saveSpy.mock.calls[0][0].customFieldAnswers).toEqual([
      { label: 'Preferred stylist', type: 'text', value: 'Bob' },
    ]);
  });

  it('creates a new customer when no email is given and the phone is new', async () => {
    const before = CUSTOMER_TEST_DATA.length;
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Cher',
          lastName: 'Cher',
          email: null,
          phone: '+1-555-1111',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(CUSTOMER_TEST_DATA.length).toBe(before + 1);
    expect(result.value.booking.customerId).toBe('mock-generated-id');
    expect(result.value.booking.createdBy).toBe('mock-generated-id');
  });

  it('rejects when the service does not exist and never saves a booking', async () => {
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({ serviceId: 'service-missing' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as ServiceNotFoundError).kind).toBe(
        'service_not_found',
      );
    }
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('rejects when the service belongs to another business', async () => {
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({
        serviceId: 'service-business-2-1',
        businessId: 'business-1',
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as ServiceNotFoundError).kind).toBe(
        'service_not_found',
      );
    }
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('rejects an assigned user from another business', async () => {
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({ userId: 'user-business-owner-2' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('rejects an unknown assigned user', async () => {
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({ userId: 'user-missing' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('assigns a valid same-business team member', async () => {
    const result = await useCase.execute(
      buildCommand({ userId: 'user-enhanced-1' }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.userId).toBe('user-enhanced-1');
  });

  it('refuses a time that is not a free slot, and saves no customer', async () => {
    slots.free = false;
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const customerSpy = jest.spyOn(customerRepository, 'save');

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.error).toMatchObject({
        kind: 'booking_conflict',
        message: 'This time is not available. Please pick another one.',
      });
    expect(saveSpy).not.toHaveBeenCalled();
    expect(customerSpy).not.toHaveBeenCalled();
  });

  it('asks for a slot of the service, with its duration and buffer', async () => {
    const service = SERVICE_TEST_DATA.find(
      (s) => s.id === 'service-haircut-1',
    )!;
    const check = jest.spyOn(slots, 'isFreeSlot');

    await useCase.execute(buildCommand());

    expect(check).toHaveBeenCalledWith({
      userId: 'user-standard-1',
      businessId: 'business-1',
      startTime: '2026-06-16T15:00:00.000Z',
      timeZone: BUSINESS_TEST_DATA.find((b) => b.id === 'business-1')!
        .locationDetails.timeZone,
      durationInMins: service.durationInMins,
      bufferTimeInMins: service.bufferTimeInMins,
    });
  });

  it("ends the booking when the service's duration is over", async () => {
    const service = SERVICE_TEST_DATA.find(
      (s) => s.id === 'service-haircut-1',
    )!;

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.booking.bookingEndTime).toBe(
      new Date(
        Date.parse('2026-06-16T15:00:00.000Z') +
          service.durationInMins * 60_000,
      ).toISOString(),
    );
  });

  it('refuses a service hidden from the booking page', async () => {
    const result = await useCase.execute(
      buildCommand({ serviceId: 'service-massage-1' }),
    );

    expect(!result.ok && result.error.kind).toBe('service_not_found');
  });

  it('refuses a team member who is not assigned to the service', async () => {
    assigned.mockResolvedValue(ok(false));
    const customerSpy = jest.spyOn(customerRepository, 'save');

    const result = await useCase.execute(buildCommand());

    expect(!result.ok && result.error.kind).toBe('unauthorized');
    expect(customerSpy).not.toHaveBeenCalled();
  });

  it.each(['suspended', 'inactive'] as const)(
    'refuses a %s team member',
    async (status) => {
      const index = USER_TEST_DATA.findIndex((u) => u.id === 'user-standard-1');
      USER_TEST_DATA[index] = User.reconstitute({
        ...(USER_TEST_DATA[index] as unknown as { props: UserProps }).props,
        status,
      });

      const result = await useCase.execute(buildCommand());

      expect(!result.ok && result.error.kind).toBe('unauthorized');
    },
  );

  it('returns booking_conflict when the slot is already taken', async () => {
    // The taken slot is a 2024 fixture, so "now" is set just before it.
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2024-08-09T09:00:00.000Z').getTime());
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(
      buildCommand({
        bookingStartTime: '2024-08-10T09:15:00.000Z',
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

  it('books another team member at a time someone else is taken', async () => {
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2024-08-09T09:00:00.000Z').getTime());
    const result = await useCase.execute(
      buildCommand({
        userId: 'user-enhanced-1',
        bookingStartTime: '2024-08-10T09:15:00.000Z',
      }),
    );

    expect(result.ok).toBe(true);
  });

  it('returns booking_conflict while the team member runs a class session', async () => {
    // class-session-yoga-1: user-standard-1, 2026-12-16T09:00Z–10:00Z
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-12-15T09:00:00.000Z').getTime());
    const result = await useCase.execute(
      buildCommand({
        bookingStartTime: '2026-12-16T09:15:00.000Z',
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('booking_conflict');
  });

  it('propagates customer_already_exists when the save races', async () => {
    const raceError: CustomerAlreadyExistsError = {
      kind: 'customer_already_exists',
      message: 'already exists',
      timestamp: new Date(),
      email: 'new.guest@example.com',
      businessId: 'business-1',
    };
    jest
      .spyOn(customerRepository, 'save')
      .mockResolvedValueOnce(err(raceError));

    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'New',
          lastName: 'Guest',
          email: 'new.guest@example.com',
          phone: '+1-555-3333',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as CustomerAlreadyExistsError).kind).toBe(
        'customer_already_exists',
      );
    }
  });

  it('propagates infrastructure errors from the customer lookup', async () => {
    const infra: InfrastructureError = {
      kind: 'infrastructure',
      message: 'boom',
      timestamp: new Date(),
      cause: new Error('boom'),
    };
    jest
      .spyOn(customerRepository, 'findByEmailAndPhone')
      .mockResolvedValueOnce(err(infra));

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('infrastructure');
    }
  });

  it('enqueues the confirmation for the address the guest typed and the team notification', async () => {
    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const [teamJobName, teamPayload] = teamNotificationAdd.mock.calls[0] as [
      string,
      BookingTeamNotificationJobData,
    ];
    expect(teamJobName).toBe('booking_created');
    expect(teamPayload.event).toBe('booking_created');
    expect(teamPayload.actorUserId).toBeNull();
    expect(teamPayload.booking.id).toBe(result.value.booking.id);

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
        bookingId: result.value.booking.id,
        bookingRef: result.value.booking.bookingId,
        bookingStartTime: '2026-06-16T15:00:00.000Z',
        bookingEndTime: '2026-06-16T15:45:00.000Z',
        serviceTitle: 'Haircut & Style',
        price: result.value.booking.serviceSnapshot.cost,
        userId: 'user-standard-1',
        customerId: result.value.booking.customerId,
        isClass: false,
      },
      recipient: {
        email: 'jane.doe@example.com',
        firstName: 'Jane',
        lastName: 'Doe',
      },
    });
  });

  it('does not enqueue a confirmation when the guest gave no email', async () => {
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Cher',
          lastName: 'Cher',
          email: null,
          phone: '+1-555-1111',
          address: null,
        },
      }),
    );

    expect(result.ok).toBe(true);
    expect(customerNotificationAdd).not.toHaveBeenCalled();
    expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
  });

  it('rejects with online_booking_disabled and writes nothing when the business has online booking off', async () => {
    const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
    const business = BUSINESS_TEST_DATA[index];
    BUSINESS_TEST_DATA[index] = business.updateVisibility({
      appearInSearchResults: business.appearInSearchResults,
      onlineBookingEnabled: false,
      updatedBy: 'test',
    });

    const customersBefore = CUSTOMER_TEST_DATA.length;
    const saveSpy = jest.spyOn(bookingRepository, 'save');
    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as OnlineBookingDisabledError).kind).toBe(
        'online_booking_disabled',
      );
    }
    expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(customerNotificationAdd).not.toHaveBeenCalled();
    expect(teamNotificationAdd).not.toHaveBeenCalled();
  });

  describe('scheduling window', () => {
    // business-1 accepts bookings up to 10 days ahead.
    const slotDaysFromNow = (days: number) => {
      const start = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      return {
        bookingStartTime: start.toISOString(),
      };
    };

    it('rejects with outside_booking_window and writes nothing for a date past the window', async () => {
      const customersBefore = CUSTOMER_TEST_DATA.length;
      const saveSpy = jest.spyOn(bookingRepository, 'save');

      const result = await useCase.execute(buildCommand(slotDaysFromNow(30)));

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('outside_booking_window');
      }
      expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(customerNotificationAdd).not.toHaveBeenCalled();
      expect(teamNotificationAdd).not.toHaveBeenCalled();
    });

    it('registers a booking inside the window', async () => {
      const result = await useCase.execute(buildCommand(slotDaysFromNow(3)));

      expect(result.ok).toBe(true);
    });
  });

  describe('lead time', () => {
    const setLeadTime = (leadTime: {
      unit: 'minutes' | 'hours' | 'days';
      value: number;
    }) => {
      const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
      const business = BUSINESS_TEST_DATA[index];
      BUSINESS_TEST_DATA[index] = business.updateBookingPolicies({
        ...business.bookingPolicies,
        leadTime,
        updatedBy: 'test',
      });
    };
    const slotMinutesFromNow = (minutes: number) => {
      const start = new Date(Date.now() + minutes * 60 * 1000);
      return {
        bookingStartTime: start.toISOString(),
      };
    };

    it.each([
      ['minutes', { unit: 'minutes' as const, value: 30 }, 29, 30],
      ['hours', { unit: 'hours' as const, value: 2 }, 119, 120],
      ['days', { unit: 'days' as const, value: 1 }, 24 * 60 - 1, 24 * 60],
    ])(
      'with a lead time in %s, rejects a start inside it and writes nothing, and accepts one at its end',
      async (_unit, leadTime, insideMins, atEndMins) => {
        setLeadTime(leadTime);
        const customersBefore = CUSTOMER_TEST_DATA.length;
        const saveSpy = jest.spyOn(bookingRepository, 'save');

        const rejected = await useCase.execute(
          buildCommand(slotMinutesFromNow(insideMins)),
        );

        expect(rejected.ok).toBe(false);
        if (!rejected.ok) {
          expect(rejected.error.kind).toBe('outside_booking_window');
        }
        expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
        expect(saveSpy).not.toHaveBeenCalled();
        expect(customerNotificationAdd).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();

        const accepted = await useCase.execute(
          buildCommand(slotMinutesFromNow(atEndMins)),
        );

        expect(accepted.ok).toBe(true);
      },
    );

    it('rejects a start in the past even with no lead time', async () => {
      setLeadTime({ unit: 'minutes', value: 0 });

      const result = await useCase.execute(
        buildCommand(slotMinutesFromNow(-60)),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('outside_booking_window');
    });
  });

  describe('custom field answers', () => {
    const fields: CustomContactField[] = [
      PREFERRED_STYLIST,
      {
        label: 'I agree to the terms',
        enabled: true,
        required: true,
        type: 'checkbox',
      },
      {
        label: 'Hair length',
        enabled: true,
        required: false,
        type: 'select',
        options: ['Short', 'Long'],
      },
      { label: 'Hidden', enabled: false, required: true, type: 'text' },
    ];

    const contact = (customFields: Record<string, string>) => ({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane.doe@example.com',
      phone: '+1-555-9999',
      customFields,
    });

    beforeEach(() => setCustomFields(fields));

    it('stores toggles as "true"/"false" and drops answers to unknown or disabled fields', async () => {
      const saveSpy = jest.spyOn(bookingRepository, 'save');
      const result = await useCase.execute(
        buildCommand({
          contact: contact({
            'Preferred stylist': ' Any ',
            'I agree to the terms': 'true',
            'Hair length': 'Long',
            Hidden: 'x',
            Unknown: 'y',
          }),
        }),
      );

      expect(result.ok).toBe(true);
      expect(saveSpy.mock.calls[0][0].customFieldAnswers).toEqual([
        { label: 'Preferred stylist', type: 'text', value: 'Any' },
        { label: 'I agree to the terms', type: 'checkbox', value: 'true' },
        { label: 'Hair length', type: 'select', value: 'Long' },
      ]);
    });

    it.each([
      [
        'an unchecked required checkbox',
        { 'I agree to the terms': 'false' },
        'required',
      ],
      [
        'a select value that is not an option',
        { 'I agree to the terms': 'true', 'Hair length': 'Medium' },
        'not_an_option',
      ],
    ])('rejects %s and writes nothing', async (_name, customFields, reason) => {
      const customersBefore = CUSTOMER_TEST_DATA.length;
      const saveSpy = jest.spyOn(bookingRepository, 'save');

      const result = await useCase.execute(
        buildCommand({ contact: contact(customFields) }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const error = result.error as InvalidCustomFieldAnswerError;
        expect(error.kind).toBe('invalid_custom_field_answer');
        expect(error.reason).toBe(reason);
      }
      expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(teamNotificationAdd).not.toHaveBeenCalled();
    });
  });

  describe('required contact fields', () => {
    const setRequiredFields = (overrides: {
      email?: { enabled: boolean; required: boolean };
      phone?: { enabled: boolean; required: boolean };
      address?: { enabled: boolean; required: boolean };
    }) => {
      const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
      const business = BUSINESS_TEST_DATA[index];
      const contact = business.bookingContactFields;
      BUSINESS_TEST_DATA[index] = business.updateBookingSetup({
        ...business.bookingSetup,
        nameEnabled: contact.name.enabled,
        nameRequired: contact.name.required,
        emailEnabled: overrides.email?.enabled ?? contact.email.enabled,
        emailRequired: overrides.email?.required ?? contact.email.required,
        phoneEnabled: overrides.phone?.enabled ?? contact.phone.enabled,
        phoneRequired: overrides.phone?.required ?? contact.phone.required,
        addressEnabled: overrides.address?.enabled ?? contact.address.enabled,
        addressRequired:
          overrides.address?.required ?? contact.address.required,
        customFields: contact.customFields,
        updatedBy: 'test',
      });
    };

    it('rejects a booking missing a required phone field and writes nothing', async () => {
      setRequiredFields({ phone: { enabled: true, required: true } });
      const customersBefore = CUSTOMER_TEST_DATA.length;
      const saveSpy = jest.spyOn(bookingRepository, 'save');

      const result = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane.doe@example.com',
            phone: '   ',
          },
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const error = result.error as MissingRequiredContactFieldError;
        expect(error.kind).toBe('missing_required_contact_field');
        expect(error.field).toBe('phone');
      }
      expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(teamNotificationAdd).not.toHaveBeenCalled();
    });

    it('rejects a booking missing a required email or address field', async () => {
      setRequiredFields({
        email: { enabled: true, required: true },
        address: { enabled: true, required: true },
      });

      const noEmail = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Jane',
            lastName: 'Doe',
            phone: '+1-555-9999',
            address: '123 Main St',
          },
        }),
      );
      expect(noEmail.ok).toBe(false);
      if (!noEmail.ok) {
        const error = noEmail.error as MissingRequiredContactFieldError;
        expect(error.kind).toBe('missing_required_contact_field');
        expect(error.field).toBe('email');
      }

      const noAddress = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane.doe@example.com',
            phone: '+1-555-9999',
          },
        }),
      );
      expect(noAddress.ok).toBe(false);
      if (!noAddress.ok) {
        const error = noAddress.error as MissingRequiredContactFieldError;
        expect(error.kind).toBe('missing_required_contact_field');
        expect(error.field).toBe('address');
      }
    });

    it('allows omitting a field that is disabled even when marked required', async () => {
      setRequiredFields({ phone: { enabled: false, required: true } });

      const result = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane.doe@example.com',
            phone: null,
          },
        }),
      );

      expect(result.ok).toBe(true);
    });
  });

  describe('terms and conditions acceptance', () => {
    const setTermsRequired = (required: boolean) => {
      const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
      BUSINESS_TEST_DATA[index] = withTermsAcceptanceRequired(
        BUSINESS_TEST_DATA[index],
        required,
      );
    };

    it.each([undefined, false])(
      'rejects when terms acceptance is required and termsAccepted is %s',
      async (termsAccepted) => {
        setTermsRequired(true);
        const customersBefore = CUSTOMER_TEST_DATA.length;
        const saveSpy = jest.spyOn(bookingRepository, 'save');

        const result = await useCase.execute(buildCommand({ termsAccepted }));

        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect((result.error as TermsNotAcceptedError).kind).toBe(
            'terms_not_accepted',
          );
        }
        expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
        expect(saveSpy).not.toHaveBeenCalled();
        expect(teamNotificationAdd).not.toHaveBeenCalled();
      },
    );

    it('records when terms were accepted when terms acceptance is required', async () => {
      setTermsRequired(true);
      const saveSpy = jest.spyOn(bookingRepository, 'save');
      const before = new Date().getTime();

      const result = await useCase.execute(
        buildCommand({ termsAccepted: true }),
      );

      const after = new Date().getTime();
      expect(result.ok).toBe(true);
      const savedBooking = saveSpy.mock.calls[0][0];
      expect(savedBooking.termsAcceptedAt).toBeInstanceOf(Date);
      expect(savedBooking.termsAcceptedAt!.getTime()).toBeGreaterThanOrEqual(
        before,
      );
      expect(savedBooking.termsAcceptedAt!.getTime()).toBeLessThanOrEqual(
        after,
      );
    });

    it('leaves termsAcceptedAt null when terms acceptance is not required', async () => {
      setTermsRequired(false);
      const saveSpy = jest.spyOn(bookingRepository, 'save');

      const result = await useCase.execute(
        buildCommand({ termsAccepted: true }),
      );

      expect(result.ok).toBe(true);
      expect(saveSpy.mock.calls[0][0].termsAcceptedAt).toBeNull();
    });
  });
});
