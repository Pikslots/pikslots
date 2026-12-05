import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  IUserRepository,
  User,
  type UpdateUserProfileCommand,
} from '@pikslots/domain';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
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

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateUserProfileUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateUserProfileUseCaseImpl);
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
});
