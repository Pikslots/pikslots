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
import { BanUserUseCaseImpl } from './ban.user.usecase.impl';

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

describe('BanUserUseCaseImpl', () => {
  let useCase: BanUserUseCaseImpl;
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
      makeSession('target-session-2', TARGET_ID, 'Standard'),
    );

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };
    cacheService = { removeMany: jest.fn().mockResolvedValue(undefined) };
    auditLogQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        BanUserUseCaseImpl,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        { provide: ISessionRepository, useClass: SessionRepositoryTestImpl },
        { provide: SessionCacheService, useValue: cacheService },
        { provide: SecurityContext, useValue: securityContext },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditLogQueue },
      ],
    }).compile();

    useCase = moduleRef.get(BanUserUseCaseImpl);
  });

  it('bans the user by suspending them with the given reason', async () => {
    const result = await useCase.execute({
      userId: TARGET_ID,
      reason: 'Spam bookings',
    });

    expect(result.ok).toBe(true);
    const stored = USER_TEST_DATA.find((u) => u.id === TARGET_ID);
    expect(stored?.status).toBe('suspended');
    expect(stored?.suspendedReason).toBe('Spam bookings');
    expect(stored?.updatedBy).toBe('user-business-owner-1');
  });

  it('stores a null reason when none is given', async () => {
    const result = await useCase.execute({ userId: TARGET_ID });

    expect(result.ok).toBe(true);
    const stored = USER_TEST_DATA.find((u) => u.id === TARGET_ID);
    expect(stored?.status).toBe('suspended');
    expect(stored?.suspendedReason).toBeNull();
  });

  it('revokes every session of the banned user', async () => {
    await useCase.execute({ userId: TARGET_ID, reason: 'Spam bookings' });

    expect(cacheService.removeMany).toHaveBeenCalledWith([
      'target-session-1',
      'target-session-2',
    ]);
    expect(SESSION_TEST_DATA.some((s) => s.userId === TARGET_ID)).toBe(false);
  });

  it('queues an audit log entry', async () => {
    await useCase.execute({ userId: TARGET_ID, reason: 'Spam bookings' });

    expect(auditLogQueue.add).toHaveBeenCalledWith(
      'audit.log.user.banned',
      expect.objectContaining({ entityId: TARGET_ID, entityType: 'user' }),
    );
  });

  it('lets a Platform Owner ban a user in another business', async () => {
    Object.assign(securityContext, {
      userId: 'user-platform-owner-1',
      role: 'Platform Owner',
      businessId: 'business-2',
    });

    const result = await useCase.execute({
      userId: 'user-business-owner-1',
      reason: 'Fraud',
    });

    expect(result.ok).toBe(true);
  });

  it('returns user_not_found when the user does not exist', async () => {
    const result = await useCase.execute({ userId: 'missing', reason: 'x' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe('user_not_found');
  });

  it.each([
    [
      'the caller targets themselves',
      {
        userId: 'user-business-owner-1',
        role: 'Business Owner',
        businessId: 'business-1',
      },
      'user-business-owner-1',
    ],
    [
      'an Admin targets a Business Owner',
      { userId: 'user-admin-1', role: 'Admin', businessId: 'business-1' },
      'user-business-owner-1',
    ],
    [
      'a Business Owner targets a user in another business',
      {
        userId: 'user-business-owner-2',
        role: 'Business Owner',
        businessId: 'business-2',
      },
      TARGET_ID,
    ],
    [
      'an Enhanced user targets a Standard user',
      { userId: 'user-enhanced-1', role: 'Enhanced', businessId: 'business-1' },
      TARGET_ID,
    ],
  ] as const)(
    'returns user_management_not_authorized when %s',
    async (_, caller, targetId) => {
      Object.assign(securityContext, caller);

      const result = await useCase.execute({ userId: targetId, reason: 'x' });

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.kind).toBe('user_management_not_authorized');
      expect(USER_TEST_DATA.find((u) => u.id === targetId)?.status).not.toBe(
        'suspended',
      );
      expect(cacheService.removeMany).not.toHaveBeenCalled();
    },
  );
});
