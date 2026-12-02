import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { IUserRepository, User } from '@pikslots/domain';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { UnbanUserUseCaseImpl } from './unban.user.usecase.impl';

const TARGET_ID = 'user-standard-1';

describe('UnbanUserUseCaseImpl', () => {
  let useCase: UnbanUserUseCaseImpl;
  let securityContext: SecurityContext;
  let auditLogQueue: { add: jest.Mock };
  let originalUsers: User[];

  const replaceTarget = (fn: (user: User) => User) => {
    const index = USER_TEST_DATA.findIndex((u) => u.id === TARGET_ID);
    USER_TEST_DATA[index] = fn(USER_TEST_DATA[index]);
  };

  beforeEach(async () => {
    if (!originalUsers) originalUsers = [...USER_TEST_DATA];
    USER_TEST_DATA.length = 0;
    USER_TEST_DATA.push(...originalUsers);

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };
    auditLogQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UnbanUserUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditLogQueue },
      ],
    }).compile();

    useCase = moduleRef.get(UnbanUserUseCaseImpl);
  });

  it('restores an accepted member to active and clears the reason', async () => {
    replaceTarget((u) =>
      u
        .acceptInvite('hashed', u.id)
        .suspend({ reason: 'Spam', suspendedBy: 'user-business-owner-1' }),
    );

    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(true);
    const stored = USER_TEST_DATA.find((u) => u.id === TARGET_ID);
    expect(stored?.status).toBe('active');
    expect(stored?.suspendedReason).toBeNull();
    expect(stored?.updatedBy).toBe('user-business-owner-1');
  });

  it('restores a member who never accepted their invite to invited', async () => {
    replaceTarget((u) =>
      u.suspend({ reason: null, suspendedBy: 'user-business-owner-1' }),
    );

    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(true);
    expect(USER_TEST_DATA.find((u) => u.id === TARGET_ID)?.status).toBe(
      'invited',
    );
  });

  it('queues an audit log entry', async () => {
    replaceTarget((u) =>
      u.suspend({ reason: null, suspendedBy: 'user-business-owner-1' }),
    );

    await useCase.execute({ userId: TARGET_ID });

    expect(auditLogQueue.add).toHaveBeenCalledWith(
      'audit.log.user.unbanned',
      expect.objectContaining({ entityId: TARGET_ID, entityType: 'user' }),
    );
  });

  it('returns user_not_suspended when the user is not banned', async () => {
    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_not_suspended');
  });

  it('returns user_not_found when the user does not exist', async () => {
    const result = await useCase.execute({ userId: 'missing' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_not_found');
  });

  it('returns user_management_not_authorized when an Enhanced user tries to unban', async () => {
    replaceTarget((u) =>
      u.suspend({ reason: null, suspendedBy: 'user-business-owner-1' }),
    );
    Object.assign(securityContext, {
      userId: 'user-enhanced-1',
      role: 'Enhanced',
    });

    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_management_not_authorized');
    expect(USER_TEST_DATA.find((u) => u.id === TARGET_ID)?.status).toBe(
      'suspended',
    );
  });
});
