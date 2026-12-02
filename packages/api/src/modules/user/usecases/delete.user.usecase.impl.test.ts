import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ISessionRepository,
  IUserRepository,
  Session,
  User,
} from '@pikslots/domain';
import { SessionCacheService } from 'src/shared/cache/session/session.cache.service';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import { SessionRepositoryTestImpl } from '../../session/repository/session.repository.fake.impl';
import { SESSION_TEST_DATA } from '../../session/repository/session.test.data';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { USER_TEST_DATA } from '../repository/user.test.data';
import { DeleteUserUseCaseImpl } from './delete.user.usecase.impl';

const TARGET_ID = 'user-standard-1';

const makeSession = (id: string, userId: string, role: User['role']) =>
  Session.reconstitute({
    id,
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

    expect(cacheService.removeMany).toHaveBeenCalledWith(['target-session-1']);
    expect(SESSION_TEST_DATA.some((s) => s.userId === TARGET_ID)).toBe(false);
  });

  it('queues an audit log entry', async () => {
    await useCase.execute({ userId: TARGET_ID });

    expect(auditLogQueue.add).toHaveBeenCalledWith(
      'audit.log.user.deleted',
      expect.objectContaining({ entityId: TARGET_ID, entityType: 'user' }),
    );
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
});
