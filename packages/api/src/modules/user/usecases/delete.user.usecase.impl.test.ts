import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  Booking,
  ClassSession,
  HasUpcomingBookingsError,
  IBookingRepository,
  ISessionRepository,
  IUserRepository,
  Session,
  User,
} from '@pikslots/domain';
import { hashSessionToken } from '../../../shared/security/session.token';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { SessionRepositoryTestImpl } from '../../session/repository/session.repository.fake.impl';
import { SESSION_TEST_DATA } from '../../session/repository/session.test.data';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { DeleteUserUseCaseImpl } from './delete.user.usecase.impl';
import { BookingRepositoryTestImpl } from '../../booking/repository/booking.repository.fake.impl';
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';

const HOUR = 60 * 60 * 1000;
const inHours = (hours: number): string =>
  new Date(Date.now() + hours * HOUR).toISOString();

const TARGET_ID = 'user-standard-1';

const makeSession = (id: string, userId: string, role: User['role']) =>
  Session.reconstitute({
    id,
    tokenHash: hashSessionToken(`token-of-${id}`),
    userId,
    role,
    os: 'macOS',
    browser: 'Chrome',
    country: 'PK',
    businessId: 'business-1',
    issuedAt: new Date('2026-10-27T12:00:00.000Z'),
    expiresAt: new Date('2099-10-27T12:00:00.000Z'),
  });

describe('DeleteUserUseCaseImpl', () => {
  let useCase: DeleteUserUseCaseImpl;
  let securityContext: SecurityContext;
  let cacheService: { removeMany: jest.Mock };
  let auditLogQueue: { add: jest.Mock };
  let originalUsers: User[];
  let originalSessions: Session[];
  let originalBookings: Booking[];
  let originalClassSessions: ClassSession[];

  beforeEach(async () => {
    if (!originalUsers) originalUsers = [...USER_TEST_DATA];
    if (!originalSessions) originalSessions = [...SESSION_TEST_DATA];
    USER_TEST_DATA.length = 0;
    USER_TEST_DATA.push(...originalUsers);
    SESSION_TEST_DATA.length = 0;
    SESSION_TEST_DATA.push(
      ...originalSessions,
      makeSession('target-session-1', TARGET_ID, 'Standard'),
    );

    if (!originalBookings) originalBookings = [...BOOKING_TEST_DATA];
    BOOKING_TEST_DATA.length = 0;
    BOOKING_TEST_DATA.push(...originalBookings);
    if (!originalClassSessions)
      originalClassSessions = [...CLASS_SESSION_TEST_DATA];
    CLASS_SESSION_TEST_DATA.length = 0;
    CLASS_SESSION_TEST_DATA.push(...originalClassSessions);

    securityContext = {
      userId: 'user-admin-1',
      role: 'Admin',
      businessId: 'business-1',
    };
    cacheService = { removeMany: jest.fn().mockResolvedValue(undefined) };
    auditLogQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteUserUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: IBookingRepository, useClass: BookingRepositoryTestImpl },
        { provide: SessionCacheService, useValue: cacheService },
        { provide: SecurityContext, useValue: securityContext },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditLogQueue },
      ],
    }).compile();

    useCase = moduleRef.get(DeleteUserUseCaseImpl);
  });

  it('soft deletes the user instead of removing the row', async () => {
    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(true);
    const stored = USER_TEST_DATA.find((u) => u.id === TARGET_ID);
    expect(stored).toBeDefined();
    expect(stored?.isDeleted).toBe(true);
    expect(stored?.deletedBy).toBe('user-admin-1');
    expect(stored?.deletedAt).toBeInstanceOf(Date);
  });

  it('revokes every session of the deleted user', async () => {
    await useCase.execute({ userId: TARGET_ID });

    const [removed] = cacheService.removeMany.mock.calls[0] as [Session[]];
    expect(removed.map((session) => session.id)).toEqual(['target-session-1']);
    expect(SESSION_TEST_DATA.some((s) => s.userId === TARGET_ID)).toBe(false);
  });

  it('returns user_not_found when the user does not exist', async () => {
    const result = await useCase.execute({ userId: 'missing' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_not_found');
  });

  it('returns user_management_not_authorized when an Admin targets another Admin', async () => {
    const result = await useCase.execute({ userId: 'user-admin-2' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_management_not_authorized');
    expect(USER_TEST_DATA.find((u) => u.id === 'user-admin-2')?.isDeleted).toBe(
      false,
    );
  });

  describe('upcoming bookings', () => {
    const expectBlocked = async (bookings: number, classSessions: number) => {
      const result = await useCase.execute({ userId: TARGET_ID });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      const error = result.error as HasUpcomingBookingsError;
      expect(error.kind).toBe('has_upcoming_bookings');
      expect(error.upcomingBookings).toBe(bookings);
      expect(error.upcomingClassSessions).toBe(classSessions);
      expect(USER_TEST_DATA.find((u) => u.id === TARGET_ID)?.isDeleted).toBe(
        false,
      );
      expect(cacheService.removeMany).not.toHaveBeenCalled();
    };

    it('refuses while the team member has a booking that has not ended', async () => {
      BOOKING_TEST_DATA.push(
        Booking.reconstitute({
          ...BOOKING_TEST_DATA[0].toProps(),
          id: 'booking-upcoming',
          userId: TARGET_ID,
          bookingStartTime: inHours(1),
          bookingEndTime: inHours(2),
        }),
      );

      await expectBlocked(1, 0);
    });

    it('refuses while the team member runs an upcoming class session', async () => {
      CLASS_SESSION_TEST_DATA.push(
        ClassSession.reconstitute({
          ...CLASS_SESSION_TEST_DATA[0].toProps(),
          id: 'session-upcoming',
          userId: TARGET_ID,
          startTime: inHours(1),
          endTime: inHours(2),
        }),
      );

      await expectBlocked(0, 1);
    });

    it('deletes when the upcoming booking was cancelled', async () => {
      BOOKING_TEST_DATA.push(
        Booking.reconstitute({
          ...BOOKING_TEST_DATA[0].toProps(),
          id: 'booking-cancelled',
          userId: TARGET_ID,
          bookingStartTime: inHours(1),
          bookingEndTime: inHours(2),
          status: 'cancelled',
        }),
      );

      const result = await useCase.execute({ userId: TARGET_ID });

      expect(result.ok).toBe(true);
    });
  });
});
