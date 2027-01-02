import {
  AlreadyJoinedClassSessionError,
  Booking,
  ClassSession,
  ClassSessionFullError,
  ClassSessionGuestSummary,
  ClassSessionNotFoundError,
  ClassSessionRepository,
  CustomFieldAnswer,
  err,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_TEST_DATA } from '../../customer/repository/customer.test.data';
import { randomUUID } from 'crypto';
import { CLASS_SESSION_TEST_DATA } from './class.session.test.data';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';

/** Booking references handed out by the fake, keyed by `${sessionId}:${customerId}`. */
export const CLASS_SESSION_GUEST_REFS = new Map<string, string>();

/** Custom field answers given to the fake, keyed by `${sessionId}:${customerId}`. */
export const CLASS_SESSION_GUEST_ANSWERS = new Map<
  string,
  CustomFieldAnswer[]
>();

/** Terms-accepted timestamps given to the fake, keyed by `${sessionId}:${customerId}`. */
export const CLASS_SESSION_GUEST_TERMS_ACCEPTED_AT = new Map<
  string,
  Date | null
>();

const guestRef = (sessionId: string, customerId: string): string => {
  const key = `${sessionId}:${customerId}`;
  let ref = CLASS_SESSION_GUEST_REFS.get(key);
  if (!ref) {
    ref = Booking.createUniqueBookingId(randomUUID());
    CLASS_SESSION_GUEST_REFS.set(key, ref);
  }
  return ref;
};

/**
 * In-memory fake for ClassSessionRepository, used for unit testing use cases.
 * Mirrors ClassSessionRepositoryImpl:
 * - every read filters isDeleted
 * - findAllByBusiness uses strict overlap (end > rangeStart AND start < rangeEnd)
 * - update returns ClassSessionNotFoundError when no active row matches
 * - guest summaries and customer lookups read CUSTOMER_TEST_DATA
 */
export class ClassSessionRepositoryTestImpl implements ClassSessionRepository {
  async save(
    session: ClassSession,
  ): Promise<Result<void, InfrastructureError>> {
    await Promise.resolve();
    CLASS_SESSION_TEST_DATA.push(session);
    return ok(undefined);
  }

  /** The fake has no concurrent writers, so the use case's own check is enough here. */
  updateIfFree(
    session: ClassSession,
  ): Promise<Result<void, ClassSessionNotFoundError | InfrastructureError>> {
    return this.update(session);
  }

  async update(
    session: ClassSession,
  ): Promise<Result<void, ClassSessionNotFoundError | InfrastructureError>> {
    await Promise.resolve();
    const index = CLASS_SESSION_TEST_DATA.findIndex(
      (s) => s.id === session.id && !s.isDeleted,
    );
    if (index === -1) {
      return err<ClassSessionNotFoundError>({
        kind: 'class_session_not_found',
        by: 'id',
        value: session.id,
        message: `Class session not found for id: ${session.id}`,
        timestamp: new Date(),
      });
    }
    CLASS_SESSION_TEST_DATA[index] = session;
    return ok(undefined);
  }

  async findById(
    id: string,
  ): Promise<Result<ClassSession | null, InfrastructureError>> {
    await Promise.resolve();
    return ok(
      CLASS_SESSION_TEST_DATA.find((s) => s.id === id && !s.isDeleted) ?? null,
    );
  }

  async findAllByBusiness(
    businessId: string,
    startDateTime: string,
    endDateTime: string,
    userId?: string,
  ): Promise<Result<ClassSession[], InfrastructureError>> {
    await Promise.resolve();
    const rangeStart = new Date(startDateTime).getTime();
    const rangeEnd = new Date(endDateTime).getTime();
    return ok(
      CLASS_SESSION_TEST_DATA.filter(
        (s) =>
          s.businessId === businessId &&
          !s.isDeleted &&
          new Date(s.endTime).getTime() > rangeStart &&
          new Date(s.startTime).getTime() < rangeEnd &&
          (userId === undefined || s.userId === userId),
      ).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    );
  }

  async findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<ClassSession[], InfrastructureError>> {
    await Promise.resolve();
    return ok(
      CLASS_SESSION_TEST_DATA.filter(
        (s) =>
          s.businessId === businessId &&
          !s.isDeleted &&
          s.guestCustomerIds.includes(customerId),
      ).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    );
  }

  async findGuestSummaries(
    sessionId: string,
  ): Promise<Result<ClassSessionGuestSummary[], InfrastructureError>> {
    await Promise.resolve();
    const session = CLASS_SESSION_TEST_DATA.find((s) => s.id === sessionId);
    if (!session) return ok([]);
    return ok(
      session.guestCustomerIds.flatMap((customerId) => {
        const customer = CUSTOMER_TEST_DATA.find((c) => c.id === customerId);
        if (!customer) return [];
        return [
          {
            customerId,
            bookingRef: guestRef(sessionId, customerId),
            fullName: customer.name,
            email: customer.email,
            profileImageUrl: customer.profileImageUrl,
            customFieldAnswers:
              CLASS_SESSION_GUEST_ANSWERS.get(`${sessionId}:${customerId}`) ??
              [],
          },
        ];
      }),
    );
  }

  async addGuestIfSeatAvailable(
    sessionId: string,
    customerId: string,
    addedBy: string,
    customFieldAnswers: CustomFieldAnswer[] = [],
    termsAcceptedAt: Date | null = null,
  ): Promise<
    Result<
      { bookingRef: string },
      | ClassSessionNotFoundError
      | ClassSessionFullError
      | AlreadyJoinedClassSessionError
      | InfrastructureError
    >
  > {
    await Promise.resolve();
    const index = CLASS_SESSION_TEST_DATA.findIndex(
      (s) => s.id === sessionId && !s.isDeleted && !s.isCancelled,
    );
    if (index === -1) {
      return err<ClassSessionNotFoundError>({
        kind: 'class_session_not_found',
        by: 'id',
        value: sessionId,
        message: `Class session not found for id: ${sessionId}`,
        timestamp: new Date(),
      });
    }
    const session = CLASS_SESSION_TEST_DATA[index];
    if (session.guestCustomerIds.includes(customerId)) {
      return err<AlreadyJoinedClassSessionError>({
        kind: 'already_joined_class_session',
        sessionId,
        customerId,
        message: 'This customer has already booked this class session',
        timestamp: new Date(),
      });
    }
    if (session.guestCount >= session.seats) {
      return err<ClassSessionFullError>({
        kind: 'class_session_full',
        sessionId,
        seats: session.seats,
        message: 'Every seat on this class session is taken',
        timestamp: new Date(),
      });
    }
    CLASS_SESSION_TEST_DATA[index] = ClassSession.reconstitute({
      ...session.toProps(),
      guestCustomerIds: [...session.guestCustomerIds, customerId],
      updatedAt: new Date(),
      updatedBy: addedBy,
    });
    CLASS_SESSION_GUEST_ANSWERS.set(`${sessionId}:${customerId}`, [
      ...customFieldAnswers,
    ]);
    CLASS_SESSION_GUEST_TERMS_ACCEPTED_AT.set(
      `${sessionId}:${customerId}`,
      termsAcceptedAt,
    );
    return ok({ bookingRef: guestRef(sessionId, customerId) });
  }

  async hasProviderConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeSessionId?: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve('');
    const start = new Date(startTime).getTime();
    const end = new Date(endTime).getTime();
    const overlaps = (otherStart: string, otherEnd: string) =>
      new Date(otherStart).getTime() < end &&
      new Date(otherEnd).getTime() > start;

    return ok(
      CLASS_SESSION_TEST_DATA.some(
        (s) =>
          s.id !== excludeSessionId &&
          s.businessId === businessId &&
          s.userId === userId &&
          !s.isDeleted &&
          !s.isCancelled &&
          overlaps(s.startTime, s.endTime),
      ) ||
        BOOKING_TEST_DATA.some(
          (b) =>
            b.businessId === businessId &&
            b.userId === userId &&
            !b.isDeleted &&
            overlaps(b.bookingStartTime, b.bookingEndTime),
        ),
    );
  }

  async findExistingCustomerIds(
    customerIds: string[],
    businessId: string,
  ): Promise<Result<string[], InfrastructureError>> {
    await Promise.resolve();
    return ok(
      customerIds.filter((id) =>
        CUSTOMER_TEST_DATA.some(
          (c) => c.id === id && c.businessId === businessId && !c.isDeleted,
        ),
      ),
    );
  }
}
