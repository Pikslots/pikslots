import { IBookingPayments } from '../../payment-transactions/services/booking.payments.port';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ClassSession,
  IBusinessRepository,
  IClassSessionRepository,
  ICustomerRepository,
  IPublicBookingPageRepository,
  ok,
  type InvalidCustomFieldAnswerError,
  type MissingRequiredContactFieldError,
  type PublicClass,
  type RegisterPublicClassBookingCommand,
  type TermsNotAcceptedError,
} from '@pikslots/domain';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import type {
  BookingCustomerNotificationJobData,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { BUSINESS_TEST_DATA } from '../../business/repository/business.fake.data';
import {
  withCustomContactFields,
  withTermsAcceptanceRequired,
} from '../../business/repository/business.test.helpers';
import {
  CLASS_SESSION_GUEST_TERMS_ACCEPTED_AT,
  ClassSessionRepositoryTestImpl,
} from '../../class-session/repository/class.session.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';
import { CustomerRepositoryTestImpl } from '../../customer/repository/customer.repository.fake.impl';
import { CUSTOMER_TEST_DATA } from '../../customer/repository/customer.test.data';
import { RegisterPublicClassBookingUseCaseImpl } from './register.public.class.booking.usecase.impl';

jest.mock('uuid', () => {
  let n = 0;
  return {
    v7: () => `01932b4a-5f3c-7e1d-b2a8-${String(++n).padStart(12, '0')}`,
  };
});

const hoursFromNow = (hours: number): string =>
  new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

function addSession(
  id: string,
  overrides: Partial<Parameters<typeof ClassSession.create>[0]> = {},
): ClassSession {
  const created = ClassSession.create({
    id,
    sessionRef: `CS${id.slice(-7).toUpperCase()}`,
    businessId: 'business-1',
    classId: 'class-yoga-1',
    userId: 'user-standard-1',
    title: 'Morning Yoga',
    colorCode: '#0d9488',
    cost: 2500,
    durationInMins: 60,
    seats: 3,
    startTime: hoursFromNow(24),
    endTime: hoursFromNow(25),
    guestCustomerIds: [],
    createdBy: 'user-business-owner-1',
    ...overrides,
  });
  if (!created.ok) throw new Error('invalid session fixture');
  CLASS_SESSION_TEST_DATA.push(created.value);
  return created.value;
}

const yoga: PublicClass = {
  id: 'class-yoga-1',
  title: 'Morning Yoga',
  description: '',
  images: [],
  durationInMins: 60,
  seats: 3,
  cost: 2500,
  colorCode: '#0d9488',
  isHiddenFromBookingPage: false,
};

function buildCommand(
  overrides: Partial<RegisterPublicClassBookingCommand> = {},
): RegisterPublicClassBookingCommand {
  return {
    businessId: 'business-1',
    classSessionId: 'session-open',
    contact: {
      firstName: 'Nadia',
      lastName: 'Ali',
      email: 'nadia.ali@example.com',
      phone: '+92 300 1112233',
    },
    termsAccepted: true,
    ...overrides,
  };
}

describe('RegisterPublicClassBookingUseCaseImpl', () => {
  let useCase: RegisterPublicClassBookingUseCaseImpl;
  let classSessionRepository: ClassSessionRepositoryTestImpl;
  let findClassByIdForBusiness: jest.Mock;
  let customerNotificationAdd: jest.Mock<
    Promise<void>,
    [string, BookingCustomerNotificationJobData]
  >;
  let teamNotificationAdd: jest.Mock<
    Promise<void>,
    [string, BookingTeamNotificationJobData]
  >;

  const originalSessions = [...CLASS_SESSION_TEST_DATA];
  const originalCustomers = [...CUSTOMER_TEST_DATA];
  const originalBusinesses = [...BUSINESS_TEST_DATA];

  beforeEach(async () => {
    CLASS_SESSION_TEST_DATA.splice(
      0,
      CLASS_SESSION_TEST_DATA.length,
      ...originalSessions,
    );
    CUSTOMER_TEST_DATA.splice(
      0,
      CUSTOMER_TEST_DATA.length,
      ...originalCustomers,
    );
    BUSINESS_TEST_DATA.splice(
      0,
      BUSINESS_TEST_DATA.length,
      ...originalBusinesses,
    );

    addSession('session-open');

    findClassByIdForBusiness = jest.fn().mockResolvedValue(ok(yoga));
    customerNotificationAdd = jest
      .fn<Promise<void>, [string, BookingCustomerNotificationJobData]>()
      .mockResolvedValue(undefined);
    teamNotificationAdd = jest
      .fn<Promise<void>, [string, BookingTeamNotificationJobData]>()
      .mockResolvedValue(undefined);

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        RegisterPublicClassBookingUseCaseImpl,
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        {
          provide: IClassSessionRepository,
          useClass: ClassSessionRepositoryTestImpl,
        },
        {
          provide: IPublicBookingPageRepository,
          useValue: { findClassByIdForBusiness },
        },
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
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

    useCase = moduleRef.get(RegisterPublicClassBookingUseCaseImpl);
    classSessionRepository = moduleRef.get(IClassSessionRepository);
  });

  it('books a seat for a new customer and returns their own booking reference', async () => {
    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.bookingRef).toMatch(/^BK[A-Z0-9]{7}$/);
    expect(result.value.bookingRef).not.toBe(result.value.session.sessionRef);

    const customer = CUSTOMER_TEST_DATA.find(
      (c) => c.email === 'nadia.ali@example.com',
    );
    expect(customer).toBeDefined();

    const stored = await classSessionRepository.findById('session-open');
    expect(stored.ok && stored.value?.guestCustomerIds).toEqual([customer!.id]);
  });

  describe('custom field answers', () => {
    beforeEach(() => {
      const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
      BUSINESS_TEST_DATA[index] = withCustomContactFields(
        BUSINESS_TEST_DATA[index],
        [
          { label: 'Waiver', enabled: true, required: true, type: 'switch' },
          {
            label: 'Level',
            enabled: true,
            required: false,
            type: 'select',
            options: ['Beginner', 'Advanced'],
          },
        ],
      );
    });

    it("stores the checked answers on the guest's seat, not on the customer", async () => {
      const result = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Nadia',
            lastName: 'Ali',
            email: 'nadia.ali@example.com',
            phone: '+92 300 1112233',
            customFields: { Waiver: 'true', Level: 'Beginner', Other: 'x' },
          },
        }),
      );

      expect(result.ok).toBe(true);
      const customer = CUSTOMER_TEST_DATA.find(
        (c) => c.email === 'nadia.ali@example.com',
      );
      expect(customer?.additionalFields).toBeNull();

      const guests =
        await classSessionRepository.findGuestSummaries('session-open');
      const guest =
        guests.ok && guests.value.find((g) => g.customerId === customer?.id);
      expect(guest && guest.customFieldAnswers).toEqual([
        { label: 'Waiver', type: 'switch', value: 'true' },
        { label: 'Level', type: 'select', value: 'Beginner' },
      ]);
    });

    it('rejects an unchecked required switch without taking a seat', async () => {
      const result = await useCase.execute(
        buildCommand({
          contact: {
            firstName: 'Nadia',
            lastName: 'Ali',
            email: 'nadia.ali@example.com',
            phone: '+92 300 1112233',
            customFields: { Waiver: 'false' },
          },
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        const error = result.error as InvalidCustomFieldAnswerError;
        expect(error.kind).toBe('invalid_custom_field_answer');
        expect(error.label).toBe('Waiver');
      }
      const stored = await classSessionRepository.findById('session-open');
      expect(stored.ok && stored.value?.guestCustomerIds).toEqual([]);
    });
  });

  it('reuses an existing customer with the same email and phone', async () => {
    const existing = CUSTOMER_TEST_DATA.find(
      (c) =>
        c.businessId === 'business-1' &&
        c.email &&
        c.primaryPhone &&
        !c.isDeleted,
    )!;
    const before = CUSTOMER_TEST_DATA.length;

    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: existing.name.firstName,
          lastName: existing.name.lastName,
          email: existing.email,
          phone: existing.primaryPhone,
        },
      }),
    );

    expect(result.ok).toBe(true);
    expect(CUSTOMER_TEST_DATA.length).toBe(before);
    const stored = await classSessionRepository.findById('session-open');
    expect(stored.ok && stored.value?.guestCustomerIds).toContain(existing.id);
  });

  it('queues a class confirmation for the guest with their booking reference', async () => {
    const result = await useCase.execute(buildCommand());
    if (!result.ok) throw new Error('expected success');

    expect(customerNotificationAdd).toHaveBeenCalledTimes(1);
    const [jobName, payload] = customerNotificationAdd.mock.calls[0];
    expect(jobName).toBe('booking_created');
    expect(payload).toMatchObject({
      event: 'booking_created',
      businessId: 'business-1',
      booking: {
        bookingRef: result.value.bookingRef,
        serviceTitle: 'Morning Yoga',
        price: 2500,
        userId: 'user-standard-1',
        isClass: true,
      },
      recipient: {
        email: 'nadia.ali@example.com',
        firstName: 'Nadia',
      },
    });
  });

  it('still books the seat when the confirmation cannot be queued', async () => {
    customerNotificationAdd.mockRejectedValueOnce(new Error('redis down'));

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
    expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
  });

  it('queues no confirmation when the guest gave no email', async () => {
    const result = await useCase.execute(
      buildCommand({
        contact: { firstName: 'No', lastName: 'Email', phone: '+1 555 0100' },
      }),
    );

    expect(result.ok).toBe(true);
    expect(customerNotificationAdd).not.toHaveBeenCalled();
  });

  it('tells the team about the new booking', async () => {
    const result = await useCase.execute(buildCommand());
    if (!result.ok) throw new Error('expected success');

    expect(teamNotificationAdd).toHaveBeenCalledTimes(1);
    const [jobName, job] = teamNotificationAdd.mock.calls[0];
    expect(jobName).toBe('booking_created');
    expect(job).toMatchObject({
      event: 'booking_created',
      businessId: 'business-1',
      actorUserId: null,
      booking: {
        id: 'session-open',
        bookingId: result.value.bookingRef,
        serviceTitle: 'Morning Yoga',
        userId: 'user-standard-1',
      },
    });
  });

  it('returns class_session_full when every seat is taken', async () => {
    addSession('session-full', {
      seats: 2,
      guestCustomerIds: ['customer-1', 'customer-2'],
    });

    const result = await useCase.execute(
      buildCommand({ classSessionId: 'session-full' }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_full');
    expect(customerNotificationAdd).not.toHaveBeenCalled();
    expect(teamNotificationAdd).not.toHaveBeenCalled();
  });

  it('returns already_joined_class_session when the customer is already a guest', async () => {
    await useCase.execute(buildCommand());

    const again = await useCase.execute(buildCommand());

    expect(again.ok).toBe(false);
    if (again.ok) return;
    expect(again.error.kind).toBe('already_joined_class_session');
  });

  it('gives only one of two bookings for the last seat', async () => {
    addSession('session-last-seat', { seats: 1 });

    const results = await Promise.all([
      useCase.execute(
        buildCommand({
          classSessionId: 'session-last-seat',
          contact: {
            firstName: 'First',
            lastName: 'Guest',
            email: 'a@x.com',
            phone: '+1 555 0101',
          },
        }),
      ),
      useCase.execute(
        buildCommand({
          classSessionId: 'session-last-seat',
          contact: {
            firstName: 'Second',
            lastName: 'Guest',
            email: 'b@x.com',
            phone: '+1 555 0102',
          },
        }),
      ),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const failed = results.find((r) => !r.ok);
    expect(failed && !failed.ok && failed.error.kind).toBe(
      'class_session_full',
    );
  });

  it('returns class_session_not_found for an unknown session', async () => {
    const result = await useCase.execute(
      buildCommand({ classSessionId: 'nope' }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_not_found');
  });

  it("returns class_session_not_found for another business's session", async () => {
    addSession('session-other-business', { businessId: 'business-2' });

    const result = await useCase.execute(
      buildCommand({ classSessionId: 'session-other-business' }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_not_found');
  });

  it('returns class_session_not_found for a cancelled session', async () => {
    addSession('session-cancelled', { label: 'Cancelled' });

    const result = await useCase.execute(
      buildCommand({ classSessionId: 'session-cancelled' }),
    );

    expect(!result.ok && result.error.kind).toBe('class_session_not_found');
  });

  it('returns class_session_not_found for a session that already started', async () => {
    addSession('session-past', {
      startTime: hoursFromNow(-2),
      endTime: hoursFromNow(-1),
    });

    const result = await useCase.execute(
      buildCommand({ classSessionId: 'session-past' }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_not_found');
  });

  it('returns class_session_not_found for a session past the scheduling window', async () => {
    addSession('session-far', {
      startTime: hoursFromNow(24 * 40),
      endTime: hoursFromNow(24 * 40 + 1),
    });

    const result = await useCase.execute(
      buildCommand({ classSessionId: 'session-far' }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_not_found');
  });

  it('returns class_session_not_found when the class was deleted', async () => {
    findClassByIdForBusiness.mockResolvedValue(ok(null));

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('class_session_not_found');
  });

  it('books a hidden class, since its direct link still works', async () => {
    findClassByIdForBusiness.mockResolvedValue(
      ok({ ...yoga, isHiddenFromBookingPage: true }),
    );

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(true);
  });

  it('returns online_booking_disabled and writes nothing when online booking is off', async () => {
    const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
    const business = BUSINESS_TEST_DATA[index];
    BUSINESS_TEST_DATA[index] = business.updateVisibility({
      appearInSearchResults: business.appearInSearchResults,
      onlineBookingEnabled: false,
      updatedBy: 'test',
    });
    const customersBefore = CUSTOMER_TEST_DATA.length;

    const result = await useCase.execute(buildCommand());

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('online_booking_disabled');
    expect(CUSTOMER_TEST_DATA.length).toBe(customersBefore);
  });

  it('rejects a class booking missing a required phone field without taking a seat', async () => {
    const result = await useCase.execute(
      buildCommand({
        contact: {
          firstName: 'Nadia',
          lastName: 'Ali',
          email: 'nadia.ali@example.com',
        },
      }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      const error = result.error as MissingRequiredContactFieldError;
      expect(error.kind).toBe('missing_required_contact_field');
      expect(error.field).toBe('phone');
    }
    const stored = await classSessionRepository.findById('session-open');
    expect(stored.ok && stored.value?.guestCustomerIds).toEqual([]);
  });

  it('enforces terms acceptance and records when it was accepted', async () => {
    const index = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-1');
    BUSINESS_TEST_DATA[index] = withTermsAcceptanceRequired(
      BUSINESS_TEST_DATA[index],
      true,
    );

    const rejected = await useCase.execute(
      buildCommand({ termsAccepted: false }),
    );
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect((rejected.error as TermsNotAcceptedError).kind).toBe(
        'terms_not_accepted',
      );
    }
    const afterReject = await classSessionRepository.findById('session-open');
    expect(afterReject.ok && afterReject.value?.guestCustomerIds).toEqual([]);

    const accepted = await useCase.execute(
      buildCommand({ termsAccepted: true }),
    );
    expect(accepted.ok).toBe(true);
    const customer = CUSTOMER_TEST_DATA.find(
      (c) => c.email === 'nadia.ali@example.com',
    );
    expect(
      CLASS_SESSION_GUEST_TERMS_ACCEPTED_AT.get(`session-open:${customer!.id}`),
    ).toBeInstanceOf(Date);
  });
});
