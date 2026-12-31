import { Test, TestingModule } from '@nestjs/testing';
import {
  ISessionRepository,
  IUserRepository,
  Session,
  SessionNotFound,
  UnauthorizedError,
  User,
} from '@pikslots/domain';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { hashSessionToken } from '../../../shared/security/session.token';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { SessionRepositoryTestImpl } from '../repository/session.repository.fake.impl';
import { SESSION_TEST_DATA } from '../repository/session.test.data';
import { DeleteSessionUseCaseImpl } from './delete.session.usecase.impl';

// One session per test user (see USER_TEST_DATA), all in business-1 unless noted.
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

const PLATFORM_OWNER: SecurityContext = {
  userId: 'user-platform-owner-1',
  role: 'Platform Owner',
  businessId: 'business-1',
};
const BUSINESS_OWNER: SecurityContext = {
  userId: 'user-business-owner-1',
  role: 'Business Owner',
  businessId: 'business-1',
};
const OTHER_BUSINESS_OWNER: SecurityContext = {
  userId: 'user-business-owner-2',
  role: 'Business Owner',
  businessId: 'business-2',
};
const ADMIN: SecurityContext = {
  userId: 'user-admin-1',
  role: 'Admin',
  businessId: 'business-1',
};
const STANDARD: SecurityContext = {
  userId: 'user-standard-1',
  role: 'Standard',
  businessId: 'business-1',
};

describe('DeleteSessionUseCaseImpl', () => {
  let useCase: DeleteSessionUseCaseImpl;
  let cacheService: { remove: jest.Mock };
  let originalData: Session[];

  const exists = (id: string) =>
    SESSION_TEST_DATA.some((session) => session.id === id);

  async function build(context: SecurityContext): Promise<void> {
    cacheService = { remove: jest.fn() };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteSessionUseCaseImpl,
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: SessionCacheService, useValue: cacheService },
        { provide: SecurityContext, useValue: context },
      ],
    }).compile();

    useCase = moduleRef.get(DeleteSessionUseCaseImpl);
  }

  beforeEach(() => {
    if (!originalData) originalData = [...SESSION_TEST_DATA];
    SESSION_TEST_DATA.length = 0;
    SESSION_TEST_DATA.push(
      ...originalData,
      makeSession('po-session', 'user-platform-owner-1', 'Platform Owner'),
      makeSession('bo-session', 'user-business-owner-1', 'Business Owner'),
      makeSession('admin-session', 'user-admin-1', 'Admin'),
      makeSession('admin-2-session', 'user-admin-2', 'Admin'),
      makeSession('standard-session', 'user-standard-1', 'Standard'),
      makeSession('standard-session-2', 'user-standard-1', 'Standard'),
    );
  });

  it('ends a session of a lower role and drops it from the cache', async () => {
    await build(ADMIN);
    const target = SESSION_TEST_DATA.find(
      (session) => session.id === 'standard-session',
    );

    const result = await useCase.execute('standard-session');

    expect(result.ok).toBe(true);
    expect(exists('standard-session')).toBe(false);
    expect(cacheService.remove).toHaveBeenCalledWith(target);
  });

  it.each([
    ['a Platform Owner', PLATFORM_OWNER, 'bo-session'],
    ['a Business Owner', BUSINESS_OWNER, 'admin-session'],
  ])(
    'lets %s end a session of a lower role',
    async (_label, context, sessionId) => {
      await build(context);

      const result = await useCase.execute(sessionId);

      expect(result.ok).toBe(true);
      expect(exists(sessionId)).toBe(false);
    },
  );

  it.each([
    ['the Platform Owner', 'po-session'],
    ['the Business Owner', 'bo-session'],
    ['another Admin', 'admin-2-session'],
  ])('denies an Admin ending a session of %s', async (_label, sessionId) => {
    await build(ADMIN);

    const result = await useCase.execute(sessionId);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
    expect(exists(sessionId)).toBe(true);
    expect(cacheService.remove).not.toHaveBeenCalled();
  });

  it('denies ending a session of another business', async () => {
    await build(OTHER_BUSINESS_OWNER);

    const result = await useCase.execute('standard-session');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
    expect(exists('standard-session')).toBe(true);
  });

  it('lets a Standard user end their own sessions, and nobody else’s', async () => {
    await build(STANDARD);

    const own = await useCase.execute('standard-session-2');
    const other = await useCase.execute('admin-session');

    expect(own.ok).toBe(true);
    expect(exists('standard-session-2')).toBe(false);
    expect(other.ok).toBe(false);
    expect(exists('admin-session')).toBe(true);
  });

  it('returns session_not_found when the session does not exist', async () => {
    await build(PLATFORM_OWNER);

    const result = await useCase.execute('missing-session');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as SessionNotFound).kind).toBe('session_not_found');
    }
  });
});
