import { Test, TestingModule } from '@nestjs/testing';
import {
  ISessionRepository,
  IUserRepository,
  Session,
  SessionNotFound,
  UnauthorizedError,
  User,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { hashSessionToken } from '../../../shared/security/session.token';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { SessionRepositoryTestImpl } from '../repository/session.repository.fake.impl';
import { SESSION_TEST_DATA } from '../repository/session.test.data';
import { GetSessionUseCaseImpl } from './get.session.usecase.impl';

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

describe('GetSessionUseCaseImpl', () => {
  let useCase: GetSessionUseCaseImpl;
  let originalData: Session[];

  async function build(context: SecurityContext): Promise<void> {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        GetSessionUseCaseImpl,
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: SecurityContext, useValue: context },
      ],
    }).compile();

    useCase = moduleRef.get(GetSessionUseCaseImpl);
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
    );
  });

  it.each([
    ['a Platform Owner', PLATFORM_OWNER, 'bo-session'],
    ['a Business Owner', BUSINESS_OWNER, 'admin-session'],
    ['an Admin', ADMIN, 'standard-session'],
  ])(
    'lets %s read a session of a lower role',
    async (_label, context, sessionId) => {
      await build(context);

      const result = await useCase.execute(sessionId);

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.id).toBe(sessionId);
    },
  );

  it.each([
    ['the Platform Owner', 'po-session'],
    ['the Business Owner', 'bo-session'],
    ['another Admin', 'admin-2-session'],
  ])('denies an Admin reading a session of %s', async (_label, sessionId) => {
    await build(ADMIN);

    const result = await useCase.execute(sessionId);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
  });

  it('denies reading a session of another business', async () => {
    await build(OTHER_BUSINESS_OWNER);

    const result = await useCase.execute('standard-session');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as UnauthorizedError).kind).toBe('unauthorized');
    }
  });

  it('lets a Standard user read their own session, and nobody else’s', async () => {
    await build(STANDARD);

    const own = await useCase.execute('standard-session');
    const other = await useCase.execute('admin-session');

    expect(own.ok).toBe(true);
    expect(other.ok).toBe(false);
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
