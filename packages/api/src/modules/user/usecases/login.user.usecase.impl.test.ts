import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  InfrastructureError,
  ISessionRepository,
  IUserRepository,
  Result,
  Session,
  ok,
} from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { LoginUserUseCaseImpl } from './login.user.usecase.impl';
import { hashSessionToken } from '../../../shared/security/session.token';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

jest.mock('uuid', () => ({
  v7: () => '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a92',
}));

describe('LoginUserUseCaseImpl', () => {
  let useCase: LoginUserUseCaseImpl;
  let hash: jest.Mocked<PasswordHashingService>;
  let sessionRepository: {
    save: jest.Mock<Promise<Result<void, InfrastructureError>>, [Session]>;
  };
  let sessionCacheService: { save: jest.Mock };

  beforeEach(async () => {
    sessionRepository = {
      save: jest
        .fn<Promise<Result<void, InfrastructureError>>, [Session]>()
        .mockResolvedValue(ok(undefined)),
    };
    sessionCacheService = { save: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        LoginUserUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: ISessionRepository, useValue: sessionRepository },
        { provide: SessionCacheService, useValue: sessionCacheService },
        { provide: PasswordHashingService, useValue: { compare: jest.fn() } },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(LoginUserUseCaseImpl);
    hash = moduleRef.get(PasswordHashingService);
  });

  it('returns a session token when credentials are valid', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'carol.active@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.sessionToken).toBeDefined();
    }
  });

  it('persists the session through the repository and caches it', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'carol.active@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(true);
    expect(sessionRepository.save).toHaveBeenCalledTimes(1);
    expect(sessionCacheService.save).toHaveBeenCalledTimes(1);
    if (result.ok) {
      const savedSession = sessionRepository.save.mock.calls[0][0];
      // the token is not the session id, and only its hash is stored
      expect(result.value.sessionToken).not.toBe(savedSession.id);
      expect(savedSession.tokenHash).not.toBe(result.value.sessionToken);
      expect(savedSession.tokenHash).toBe(
        hashSessionToken(result.value.sessionToken),
      );
    }
  });

  it('returns unauthorized when password mismatch', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(false);

    const result = await useCase.execute({
      email: 'carol@acme.com',
      password: 'bad',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthenticated');
    if (!result.ok) {
      expect(result.error.kind).toBe('unauthenticated');
      expect(result.error.message).toBeDefined();
    }
  });

  it('returns unauthorized when the username is given in place of the email', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'admin_user_2',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthenticated');
  });

  it('returns user_no_access when user role is No Access', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'frank@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_no_access');
    if (!result.ok) {
      expect(result.error.kind).toBe('user_no_access');
      expect(result.error.message).toBeDefined();
    }
  });

  it('returns user_inactive when user is inactive', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'inactive@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.kind).toBe('user_inactive');
    }
  });

  it('returns user_suspended when user is suspended', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'suspended@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.kind).toBe('user_suspended');
    }
  });

  it('returns user_suspended when user has been banned', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);
    const index = USER_TEST_DATA.findIndex((u) => u.id === 'user-standard-1');
    const original = USER_TEST_DATA[index];
    USER_TEST_DATA[index] = original.suspend({
      reason: 'Spam bookings',
      suspendedBy: 'user-admin-1',
    });

    try {
      const result = await useCase.execute({
        email: 'eve@acme.com',
        password: 'pw',
        os: 'macOS',
        browser: 'Chrome',
        country: 'PK',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('user_suspended');
      }
    } finally {
      USER_TEST_DATA[index] = original;
    }
  });

  it('returns user_suspended when user is suspended without a reason', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);
    const index = USER_TEST_DATA.findIndex((u) => u.id === 'user-standard-1');
    const original = USER_TEST_DATA[index];
    USER_TEST_DATA[index] = original.suspend({
      reason: null,
      suspendedBy: 'user-admin-1',
    });

    try {
      const result = await useCase.execute({
        email: 'eve@acme.com',
        password: 'pw',
        os: 'macOS',
        browser: 'Chrome',
        country: 'PK',
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('user_suspended');
      }
    } finally {
      USER_TEST_DATA[index] = original;
    }
  });

  it('returns user_invited_error when user is invited', async () => {
    (hash.compare as jest.Mock).mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'invited@acme.com',
      password: 'pw',
      os: 'macOS',
      browser: 'Chrome',
      country: 'PK',
    });

    expect(result.ok).toBe(false);

    if (!result.ok) {
      expect(result.error.kind).toBe('user_invited');
    }
  });
});
