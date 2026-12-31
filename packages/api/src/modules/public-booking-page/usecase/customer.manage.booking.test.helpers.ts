import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Booking,
  IBookingRepository,
  IBusinessRepository,
  ICustomerRepository,
  IServiceRepository,
  IUserRepository,
} from '@pikslots/domain';
import { Cacheable } from 'cacheable';
import { CACHE } from '../../../shared/cache/cache.tokens';
import { CustomerManageBookingCodeService } from '../../../shared/cache/customer-manage-booking/customer.manage.booking.code.service';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import { CustomerManageBookingTokenService } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { SigningKeyService } from '../../../shared/security/signing/signing.key.service';
import { testSigningKeys } from '../../../shared/security/signing/signing.key.testing';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
  EMAIL_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { BUSINESS_TEST_DATA } from '../../business/repository/business.fake.data';
import { BusinessRepositoryTestImpl } from '../../business/repository/business.repository.fake.impl';
import { withCustomerManageBookingSettings } from '../../business/repository/business.test.helpers';
import { CustomerRepositoryTestImpl } from '../../customer/repository/customer.repository.fake.impl';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { CustomerCancelBookingUseCaseImpl } from './customer.cancel.booking.usecase.impl';
import { CustomerFindBookingUseCaseImpl } from './customer.find.booking.usecase.impl';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { CustomerManageBookingNotifications } from './customer.manage.booking.notifications';
import { CustomerRequestBookingCodeUseCaseImpl } from './customer.request.booking.code.usecase.impl';
import { CustomerRescheduleBookingUseCaseImpl } from './customer.reschedule.booking.usecase.impl';
import { ServiceRepositoryTestImpl } from '../../service/repository/service.repository.fake.impl';
import { TeamMemberSlotsService } from '../../user/services/team.member.slots.service';
import { TeamMemberSlotsFake } from '../../user/services/team.member.slots.service.fake';

const HOUR = 3_600_000;

/** A whole hour `hours` from now, so slot arithmetic stays readable. */
export function hoursFromNow(hours: number): string {
  const start = new Date(Date.now() + hours * HOUR);
  start.setUTCMinutes(0, 0, 0);
  return start.toISOString();
}

export function futureBooking(
  startIso: string,
  id = 'booking-manage-1',
): Booking {
  return Booking.reconstitute({
    id,
    bookingId: 'BKMANAGE1',
    bookingStartTime: startIso,
    bookingEndTime: new Date(Date.parse(startIso) + 30 * 60_000).toISOString(),
    businessId: 'business-1',
    serviceId: 'service-haircut-1',
    userId: 'user-standard-1',
    customerId: 'customer-1',
    serviceSnapshot: {
      title: 'Haircut',
      durationInMins: 30,
      cost: 25,
      colorCode: '#F54927',
    },
    status: 'confirmed',
    notes: null,
    customFieldAnswers: [],
    createdAt: new Date(),
    createdBy: 'customer-1',
    updatedAt: new Date(),
    updatedBy: 'customer-1',
    deletedAt: null,
    deletedBy: null,
    isDeleted: false,
  });
}

type ManageSettings = Parameters<typeof withCustomerManageBookingSettings>[1];

export interface CustomerManageBookingTestContext {
  find: CustomerFindBookingUseCaseImpl;
  requestCode: CustomerRequestBookingCodeUseCaseImpl;
  cancel: CustomerCancelBookingUseCaseImpl;
  reschedule: CustomerRescheduleBookingUseCaseImpl;
  tokens: CustomerManageBookingTokenService;
  codes: CustomerManageBookingCodeService;
  slots: TeamMemberSlotsFake; // set `free` to false to leave the team member no free slot
  emailQueue: { add: jest.Mock }; // the code emails the use case queued
  teamQueue: { add: jest.Mock };
  customerQueue: { add: jest.Mock };
  settings(overrides?: Partial<ManageSettings>): void; // turns reschedule and cancel on for business-1, with a 1 hour policy
  seed(startIso: string): { booking: Booking; token: string }; // adds a booking and signs its link
  lastEmailedCode(): string; // the code the customer would read in their inbox
}

/**
 * Registers a fresh Nest module before each test and puts the test data back
 * after it. Read the use cases from the returned context inside a test, not at
 * the top of the file: they are only set once `beforeEach` has run.
 */
export function useCustomerManageBookingTestModule(): CustomerManageBookingTestContext {
  let module: TestingModule;
  const emailQueue = { add: jest.fn() };
  const teamQueue = { add: jest.fn() };
  const customerQueue = { add: jest.fn() };

  const originalBookingCount = BOOKING_TEST_DATA.length;
  const businessIndex = BUSINESS_TEST_DATA.findIndex(
    (b) => b.id === 'business-1',
  );
  const originalBusiness = BUSINESS_TEST_DATA[businessIndex];

  const ctx = {
    emailQueue,
    teamQueue,
    customerQueue,
    settings(overrides: Partial<ManageSettings> = {}) {
      BUSINESS_TEST_DATA[businessIndex] = withCustomerManageBookingSettings(
        originalBusiness,
        {
          allowRescheduling: true,
          allowCancellations: true,
          cancellationPolicy: { unit: 'hours', value: 1 },
          ...overrides,
        },
      );
    },
    seed(startIso: string) {
      const booking = futureBooking(startIso);
      BOOKING_TEST_DATA.push(booking);
      const token = ctx.tokens.sign({
        bookingId: booking.id,
        businessId: booking.businessId,
        bookingStartTime: booking.bookingStartTime,
        bookingEndTime: booking.bookingEndTime,
      });
      return { booking, token };
    },
    lastEmailedCode() {
      const call = emailQueue.add.mock.calls.at(-1) as [
        string,
        { context: { otp: string } },
      ];
      return call[1].context.otp;
    },
  } as CustomerManageBookingTestContext;

  beforeEach(async () => {
    emailQueue.add.mockReset().mockResolvedValue(undefined);
    teamQueue.add.mockReset();
    customerQueue.add.mockReset();
    ctx.settings();

    module = await Test.createTestingModule({
      providers: [
        CustomerFindBookingUseCaseImpl,
        CustomerRequestBookingCodeUseCaseImpl,
        CustomerCancelBookingUseCaseImpl,
        CustomerRescheduleBookingUseCaseImpl,
        CustomerManageBookingLoader,
        CustomerManageBookingNotifications,
        CustomerManageBookingTokenService,
        { provide: SigningKeyService, useValue: testSigningKeys() },
        CustomerManageBookingCodeService,
        OtpService,
        { provide: CACHE, useValue: new Cacheable() },
        {
          provide: ConfigService,
          useValue: { getOrThrow: () => 'test-secret', get: () => '' },
        },
        { provide: getQueueToken(EMAIL_QUEUE), useValue: emailQueue },
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: IServiceRepository, useClass: ServiceRepositoryTestImpl },
        {
          provide: TeamMemberSlotsService,
          useClass: TeamMemberSlotsFake,
        },
        {
          provide: getQueueToken(BOOKING_TEAM_NOTIFICATION_QUEUE),
          useValue: teamQueue,
        },
        {
          provide: getQueueToken(BOOKING_CUSTOMER_NOTIFICATION_QUEUE),
          useValue: customerQueue,
        },
      ],
    }).compile();

    ctx.find = module.get(CustomerFindBookingUseCaseImpl);
    ctx.requestCode = module.get(CustomerRequestBookingCodeUseCaseImpl);
    ctx.cancel = module.get(CustomerCancelBookingUseCaseImpl);
    ctx.reschedule = module.get(CustomerRescheduleBookingUseCaseImpl);
    ctx.tokens = module.get(CustomerManageBookingTokenService);
    ctx.codes = module.get(CustomerManageBookingCodeService);
    ctx.slots = module.get(TeamMemberSlotsService);
  });

  afterEach(async () => {
    BOOKING_TEST_DATA.splice(originalBookingCount);
    BUSINESS_TEST_DATA[businessIndex] = originalBusiness;
    await module.close();
  });

  return ctx;
}
