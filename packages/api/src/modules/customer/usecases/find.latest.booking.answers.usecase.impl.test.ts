import { Test, TestingModule } from '@nestjs/testing';
import {
  Booking,
  type CustomFieldAnswer,
  type CustomerNotFoundError,
  ICustomerRepository,
  type UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { CLASS_SESSION_GUEST_ANSWERS } from '../../class-session/repository/class.session.repository.fake.impl';
import { CustomerRepositoryTestImpl } from '../repository/customer.repository.fake.impl';
import { FindLatestBookingAnswersUseCaseImpl } from './find.latest.booking.answers.usecase.impl';

const HAIR: CustomFieldAnswer[] = [
  { label: 'Hair type', type: 'select', value: 'Wavy' },
];
const WAIVER: CustomFieldAnswer[] = [
  { label: 'Waiver', type: 'switch', value: 'true' },
];

/** A copy of customer-1's haircut booking, booked at `createdAt`, with the given answers. */
function bookingWithAnswers(
  id: string,
  createdAt: string,
  answers: CustomFieldAnswer[],
  isDeleted = false,
): Booking {
  const base = BOOKING_TEST_DATA.find((b) => b.id === 'booking-1')!;
  return Booking.reconstitute({
    ...base.toProps(),
    id,
    bookingId: `BK-${id}`,
    customFieldAnswers: answers,
    createdAt: new Date(createdAt),
    isDeleted,
  });
}

describe('FindLatestBookingAnswersUseCaseImpl', () => {
  let useCase: FindLatestBookingAnswersUseCaseImpl;
  let securityContext: SecurityContext;
  let originalBookings: Booking[];

  beforeEach(async () => {
    if (!originalBookings) originalBookings = [...BOOKING_TEST_DATA];
    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...originalBookings);
    CLASS_SESSION_GUEST_ANSWERS.clear();

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        FindLatestBookingAnswersUseCaseImpl,
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(FindLatestBookingAnswersUseCaseImpl);
  });

  afterAll(() => CLASS_SESSION_GUEST_ANSWERS.clear());

  it('returns null when no booking of the customer has answers', async () => {
    const result = await useCase.execute({ customerId: 'customer-1' });
    expect(result).toEqual({ ok: true, value: null });
  });

  it('returns the answers of the most recently made booking, skipping deleted ones', async () => {
    BOOKING_TEST_DATA.push(
      bookingWithAnswers('older', '2030-01-01T00:00:00Z', HAIR),
      bookingWithAnswers('newer', '2030-02-01T00:00:00Z', [
        { label: 'Hair type', type: 'select', value: 'Curly' },
      ]),
      bookingWithAnswers('deleted', '2030-03-01T00:00:00Z', HAIR, true),
      // Newest of all, but without answers.
      bookingWithAnswers('no-answers', '2030-04-01T00:00:00Z', []),
    );

    const result = await useCase.execute({ customerId: 'customer-1' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      bookingRef: 'BK-newer',
      title: 'Haircut',
      startTime: '2024-08-10T09:00:00.000Z',
      answers: [{ label: 'Hair type', type: 'select', value: 'Curly' }],
    });
  });

  it('picks a class seat when it was booked after the latest appointment', async () => {
    BOOKING_TEST_DATA.push(
      bookingWithAnswers('old', '2020-01-01T00:00:00Z', HAIR),
    );
    CLASS_SESSION_GUEST_ANSWERS.set('class-session-yoga-1:customer-1', WAIVER);

    const result = await useCase.execute({ customerId: 'customer-1' });

    expect(result.ok && result.value?.title).toBe('Morning Yoga Flow');
    expect(result.ok && result.value?.answers).toEqual(WAIVER);
  });

  it('returns customer_not_found for an unknown customer', async () => {
    const result = await useCase.execute({ customerId: 'nobody' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as CustomerNotFoundError).kind).toBe(
        'customer_not_found',
      );
    }
  });

  it('refuses a caller from another business', async () => {
    Object.assign(securityContext, { businessId: 'business-2' });
    const result = await useCase.execute({ customerId: 'customer-1' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
  });
});
