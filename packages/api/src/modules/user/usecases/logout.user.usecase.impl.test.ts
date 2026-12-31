import { Test, TestingModule } from '@nestjs/testing';
import { ISessionRepository, Session, SessionNotFound } from '@pikslots/domain';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { SessionRepositoryTestImpl } from '../../session/repository/session.repository.fake.impl';
import {
  SESSION_TEST_DATA,
  SESSION_TEST_TOKENS,
} from '../../session/repository/session.test.data';
import { LogoutUserUseCaseImpl } from './logout.user.usecase.impl';

const ADMIN_SESSION_ID = '01932b4a-5f3c-7e1d-b2a8-3c9d4e5f6a7b';

describe('LogoutUserUseCaseImpl', () => {
  let useCase: LogoutUserUseCaseImpl;
  let repository: SessionRepositoryTestImpl;
  let cacheService: { removeByToken: jest.Mock };
  let originalData: Session[];

  beforeEach(async () => {
    if (!originalData) originalData = [...SESSION_TEST_DATA];
    SESSION_TEST_DATA.length = 0;
    SESSION_TEST_DATA.push(...originalData);

    cacheService = { removeByToken: jest.fn() };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        LogoutUserUseCaseImpl,
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: SessionCacheService, useValue: cacheService },
      ],
    }).compile();

    useCase = moduleRef.get(LogoutUserUseCaseImpl);
    repository = moduleRef.get(ISessionRepository);
  });

  it('deletes the session behind the token and removes it from the cache', async () => {
    const deleteSpy = jest.spyOn(repository, 'delete');

    const result = await useCase.execute({
      sessionToken: SESSION_TEST_TOKENS.admin,
    });

    expect(result.ok).toBe(true);
    expect(deleteSpy).toHaveBeenCalledWith(ADMIN_SESSION_ID);
    expect(cacheService.removeByToken).toHaveBeenCalledWith(
      SESSION_TEST_TOKENS.admin,
    );
    expect(
      SESSION_TEST_DATA.some((session) => session.id === ADMIN_SESSION_ID),
    ).toBe(false);
  });

  it('does not accept a session id in place of the token', async () => {
    const result = await useCase.execute({ sessionToken: ADMIN_SESSION_ID });

    expect(result.ok).toBe(false);
    expect(
      SESSION_TEST_DATA.some((session) => session.id === ADMIN_SESSION_ID),
    ).toBe(true);
  });

  it('still removes the cache entry when the session is not found in the repository', async () => {
    const result = await useCase.execute({ sessionToken: 'unknown-token' });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect((result.error as SessionNotFound).kind).toBe('session_not_found');
    }
    expect(cacheService.removeByToken).toHaveBeenCalledWith('unknown-token');
  });
});
