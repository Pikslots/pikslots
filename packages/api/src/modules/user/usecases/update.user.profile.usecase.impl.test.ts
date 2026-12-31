import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  err,
  ISessionRepository,
  IUserRepository,
  ok,
  User,
  type InfrastructureError,
  type UpdateUserProfileCommand,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { UpdateUserProfileUseCaseImpl } from './update.user.profile.usecase.impl';

function buildCommand(
  userId: string,
  overrides: Partial<UpdateUserProfileCommand> = {},
): UpdateUserProfileCommand {
  const user = USER_TEST_DATA.find((u) => u.id === userId);
  return {
    userId,
    firstName: user?.name.firstName ?? 'First',
    lastName: user?.name.lastName ?? 'Last',
    email: user?.email ?? 'someone@example.com',
    ...overrides,
  };
}

describe('UpdateUserProfileUseCaseImpl', () => {
  let useCase: UpdateUserProfileUseCaseImpl;
  let securityContext: SecurityContext;
  let originalUsers: User[];
  let sessionRepository: {
    findAllByUserId: jest.Mock;
    deleteAllByUserId: jest.Mock;
  };
  let sessionCacheService: { removeMany: jest.Mock };

  const findUser = (id: string) => USER_TEST_DATA.find((u) => u.id === id);

  beforeEach(async () => {
    if (!originalUsers) originalUsers = [...USER_TEST_DATA];
    USER_TEST_DATA.length = 0;
    USER_TEST_DATA.push(...originalUsers);

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    sessionRepository = {
      findAllByUserId: jest
        .fn()
        .mockResolvedValue(ok([{ id: 'session-1' }, { id: 'session-2' }])),
      deleteAllByUserId: jest.fn().mockResolvedValue(ok(undefined)),
    };
    sessionCacheService = {
      removeMany: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateUserProfileUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: ISessionRepository, useValue: sessionRepository },
        { provide: SessionCacheService, useValue: sessionCacheService },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateUserProfileUseCaseImpl);
  });

  describe('an email another user already has', () => {
    it('returns user_already_exists and leaves the email as it was', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { email: 'bob@acme.com' }), // user-business-owner-1's email
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('user_already_exists');
        expect(result.error).toMatchObject({ field: 'email' });
      }
      expect(findUser('user-admin-1')?.email).toBe('carol@acme.com');
    });

    it('lets a user keep their own email', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { firstName: 'Renamed' }),
      );

      expect(result.ok).toBe(true);
    });
  });

  describe('who can be edited', () => {
    it('lets a Business Owner edit a member below them in their business', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { firstName: 'Renamed' }),
      );

      expect(result.ok).toBe(true);
      expect(findUser('user-admin-1')?.name.firstName).toBe('Renamed');
    });

    it('lets a member edit their own profile', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
      });

      const result = await useCase.execute(
        buildCommand('user-standard-1', { firstName: 'Me' }),
      );

      expect(result.ok).toBe(true);
      expect(findUser('user-standard-1')?.name.firstName).toBe('Me');
    });

    it('blocks a Business Owner from editing a Platform Owner who switched into their business', async () => {
      const result = await useCase.execute(
        buildCommand('user-platform-owner-1', { email: 'takeover@evil.com' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
      expect(findUser('user-platform-owner-1')?.email).not.toBe(
        'takeover@evil.com',
      );
    });

    it('blocks an Admin from editing a Business Owner in their business', async () => {
      Object.assign(securityContext, { userId: 'user-admin-1', role: 'Admin' });

      const result = await useCase.execute(
        buildCommand('user-business-owner-1', { firstName: 'Changed' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    });

    it('blocks an Admin from editing another Admin', async () => {
      Object.assign(securityContext, { userId: 'user-admin-1', role: 'Admin' });

      const result = await useCase.execute(buildCommand('user-admin-2'));

      expect(result.ok).toBe(false);
    });

    it('blocks a Business Owner from editing a user in another business', async () => {
      Object.assign(securityContext, {
        userId: 'user-business-owner-2',
        businessId: 'business-2',
      });

      const result = await useCase.execute(buildCommand('user-standard-1'));

      expect(result.ok).toBe(false);
    });

    it('returns user_not_found when the user does not exist', async () => {
      const result = await useCase.execute(buildCommand('missing'));

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('user_not_found');
    });
  });

  describe('role changes', () => {
    it('lets a Business Owner change the role of a member below them', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(true);
      expect(findUser('user-admin-1')?.role).toBe('Standard');
    });

    it('blocks a member from promoting themselves', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
      });

      const result = await useCase.execute(
        buildCommand('user-standard-1', { role: 'Enhanced' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
      expect(findUser('user-standard-1')?.role).toBe('Standard');
    });

    it('allows a self edit that sends back the unchanged role', async () => {
      Object.assign(securityContext, {
        userId: 'user-standard-1',
        role: 'Standard',
      });

      const result = await useCase.execute(
        buildCommand('user-standard-1', { role: 'Standard', firstName: 'Me' }),
      );

      expect(result.ok).toBe(true);
    });

    it('blocks a Business Owner from demoting a Platform Owner', async () => {
      const result = await useCase.execute(
        buildCommand('user-platform-owner-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(false);
      expect(findUser('user-platform-owner-1')?.role).toBe('Platform Owner');
    });
  });

  describe('sessions after a role change', () => {
    it('ends every session of the member whose role changed', async () => {
      const result = await useCase.execute(
        buildCommand('user-enhanced-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(true);
      expect(sessionRepository.findAllByUserId).toHaveBeenCalledWith(
        'user-enhanced-1',
      );
      expect(sessionCacheService.removeMany).toHaveBeenCalledWith([
        { id: 'session-1' },
        { id: 'session-2' },
      ]);
      expect(sessionRepository.deleteAllByUserId).toHaveBeenCalledWith(
        'user-enhanced-1',
      );
    });

    it('ends them on a promotion too', async () => {
      const result = await useCase.execute(
        buildCommand('user-standard-1', { role: 'Admin' }),
      );

      expect(result.ok).toBe(true);
      expect(sessionRepository.deleteAllByUserId).toHaveBeenCalledWith(
        'user-standard-1',
      );
    });

    it('keeps the sessions when the role is sent back unchanged', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { role: 'Admin', firstName: 'Renamed' }),
      );

      expect(result.ok).toBe(true);
      expect(sessionCacheService.removeMany).not.toHaveBeenCalled();
      expect(sessionRepository.deleteAllByUserId).not.toHaveBeenCalled();
    });

    it('keeps the sessions when no role is sent', async () => {
      const result = await useCase.execute(
        buildCommand('user-admin-1', { firstName: 'Renamed' }),
      );

      expect(result.ok).toBe(true);
      expect(sessionRepository.deleteAllByUserId).not.toHaveBeenCalled();
    });

    it('keeps the sessions when the role change is refused', async () => {
      const result = await useCase.execute(
        buildCommand('user-platform-owner-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(false);
      expect(sessionRepository.deleteAllByUserId).not.toHaveBeenCalled();
    });

    it('still deletes the stored sessions when they could not be listed for the cache', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'db down',
        timestamp: new Date(),
        cause: new Error('db down'),
      };
      sessionRepository.findAllByUserId.mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(
        buildCommand('user-enhanced-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(true);
      expect(sessionCacheService.removeMany).not.toHaveBeenCalled();
      expect(sessionRepository.deleteAllByUserId).toHaveBeenCalledWith(
        'user-enhanced-1',
      );
    });

    it('returns the error when the stored sessions could not be deleted', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'db down',
        timestamp: new Date(),
        cause: new Error('db down'),
      };
      sessionRepository.deleteAllByUserId.mockResolvedValueOnce(
        err(infraError),
      );

      const result = await useCase.execute(
        buildCommand('user-enhanced-1', { role: 'Standard' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(infraError);
    });
  });
});
