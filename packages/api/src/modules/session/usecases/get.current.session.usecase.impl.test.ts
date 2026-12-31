import { Test, TestingModule } from '@nestjs/testing';
import { ISessionRepository, Session, SessionNotFound } from '@pikslots/domain';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { SessionRepositoryTestImpl } from '../repository/session.repository.fake.impl';
import {
  EXPIRED_SESSION,
  SESSION_TEST_DATA,
  SESSION_TEST_TOKENS,
} from '../repository/session.test.data';
import { GetCurrentSessionUseCaseImpl } from './get.current.session.usecase.impl';

const ADMIN_SESSION_ID = '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b';

describe('GetCurrentSessionUseCaseImpl', () => {
  let useCase: GetCurrentSessionUseCaseImpl;
  let repository: SessionRepositoryTestImpl;
  let cacheService: { save: jest.Mock; getByToken: jest.Mock };
  let originalData: Session[];

  beforeEach(async () => {
    if (!originalData) originalData = [...SESSION_TEST_DATA];
    SESSION_TEST_DATA.length = 0;
    SESSION_TEST_DATA.push(...originalData);

    cacheService = {
      save: jest.fn(),
      getByToken: jest.fn().mockResolvedValue(null),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        GetCurrentSessionUseCaseImpl,
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: SessionCacheService, useValue: cacheService },
      ],
    }).compile();

    useCase = moduleRef.get(GetCurrentSessionUseCaseImpl);
    repository = moduleRef.get(ISessionRepository);
  });

  it('returns a cached session without hitting the repository', async () => {
    const cached = SESSION_TEST_DATA[0];
    cacheService.getByToken.mockResolvedValue(cached);
    const findSpy = jest.spyOn(repository, 'findByTokenHash');

    const result = await useCase.execute(SESSION_TEST_TOKENS.admin);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.id).toBe(cached.id);
    expect(cacheService.getByToken).toHaveBeenCalledWith(
      SESSION_TEST_TOKENS.admin,
    );
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('finds the session by its token and caches it on a miss', async () => {
    const result = await useCase.execute(SESSION_TEST_TOKENS.admin);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(ADMIN_SESSION_ID);
      expect(cacheService.save).toHaveBeenCalledWith(result.value);
    }
  });

  it('does not accept a session id in place of the token', async () => {
    const result = await useCase.execute(ADMIN_SESSION_ID);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as SessionNotFound).kind).toBe('session_not_found');
    }
    expect(cacheService.save).not.toHaveBeenCalled();
  });

  it('does not accept the stored token hash in place of the token', async () => {
    const result = await useCase.execute(SESSION_TEST_DATA[0].tokenHash);

    expect(result.ok).toBe(false);
  });

  it('returns session_not_found for an unknown token', async () => {
    const result = await useCase.execute('unknown-token');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as SessionNotFound).kind).toBe('session_not_found');
    }
    expect(cacheService.save).not.toHaveBeenCalled();
  });

  it('returns session_not_found for an expired session', async () => {
    SESSION_TEST_DATA.push(EXPIRED_SESSION);

    const result = await useCase.execute(SESSION_TEST_TOKENS.expired);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as SessionNotFound).kind).toBe('session_not_found');
    }
    expect(cacheService.save).not.toHaveBeenCalled();
  });
});
