import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  err,
  InfrastructureError,
  ISessionRepository,
  IUserRepository,
  ok,
  User,
} from '@pikslots/domain';
import { ChangePasswordUseCaseImpl } from './change.password.usecase.impl';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
  USER_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { USER_NOTIFICATION_JOBS } from '../../../shared/queue/jobs';

const COMMAND = {
  userId: 'user-1',
  currentSessionId: 'session-1',
  currentPassword: 'OldPassword123!',
  newPassword: 'NewPassword123!',
};

const DATABASE_DOWN: InfrastructureError = {
  kind: 'infrastructure',
  message: 'database down',
  cause: new Error('database down'),
  timestamp: new Date(),
};

const makeUser = (): User =>
  User.create({
    id: 'user-1',
    username: 'jane',
    password: 'old-hash',
    businessId: 'business-1',
    name: { firstName: 'Jane', lastName: 'Doe' },
    email: 'jane@acme.com',
    role: 'Standard',
    bookingUrl: 'jane-doe',
    createdBy: 'system',
    status: 'active',
  });

describe('ChangePasswordUseCaseImpl', () => {
  let useCase: ChangePasswordUseCaseImpl;
  let userRepository: { findById: jest.Mock; update: jest.Mock };
  let sessionRepository: {
    findAllByUserId: jest.Mock;
    deleteOthersByUserId: jest.Mock;
  };
  let sessionCacheService: { removeMany: jest.Mock };
  let passwordHashingService: { compare: jest.Mock; hash: jest.Mock };
  let auditLogQueue: { add: jest.Mock };
  let notificationQueue: { add: jest.Mock };

  beforeEach(async () => {
    userRepository = {
      findById: jest.fn().mockResolvedValue(ok(makeUser())),
      update: jest.fn().mockResolvedValue(ok(undefined)),
    };
    sessionRepository = {
      findAllByUserId: jest
        .fn()
        .mockResolvedValue(
          ok([{ id: 'session-1' }, { id: 'session-2' }, { id: 'session-3' }]),
        ),
      deleteOthersByUserId: jest.fn().mockResolvedValue(ok(undefined)),
    };
    sessionCacheService = {
      removeMany: jest.fn().mockResolvedValue(undefined),
    };
    passwordHashingService = {
      compare: jest.fn().mockResolvedValue(true),
      hash: jest.fn().mockResolvedValue('new-hash'),
    };
    auditLogQueue = { add: jest.fn().mockResolvedValue(undefined) };
    notificationQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ChangePasswordUseCaseImpl,
        { provide: IUserRepository, useValue: userRepository },
        { provide: ISessionRepository, useValue: sessionRepository },
        { provide: SessionCacheService, useValue: sessionCacheService },
        { provide: PasswordHashingService, useValue: passwordHashingService },
        { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: auditLogQueue },
        {
          provide: getQueueToken(USER_NOTIFICATION_QUEUE),
          useValue: notificationQueue,
        },
      ],
    }).compile();

    useCase = moduleRef.get(ChangePasswordUseCaseImpl);
  });

  const expectNothingChanged = () => {
    expect(userRepository.update).not.toHaveBeenCalled();
    expect(sessionCacheService.removeMany).not.toHaveBeenCalled();
    expect(sessionRepository.deleteOthersByUserId).not.toHaveBeenCalled();
    expect(auditLogQueue.add).not.toHaveBeenCalled();
    expect(notificationQueue.add).not.toHaveBeenCalled();
  };

  it('saves the new password and ends every session but the current one', async () => {
    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(true);
    expect(passwordHashingService.compare).toHaveBeenCalledWith(
      'OldPassword123!',
      'old-hash',
    );
    const [updated] = userRepository.update.mock.calls[0] as [User];
    expect(updated.password).toBe('new-hash');
    expect(sessionCacheService.removeMany).toHaveBeenCalledWith([
      { id: 'session-2' },
      { id: 'session-3' },
    ]);
    expect(sessionRepository.deleteOthersByUserId).toHaveBeenCalledWith(
      'user-1',
      'session-1',
    );
  });

  it('writes an activity log entry without either password', async () => {
    await useCase.execute(COMMAND);

    expect(auditLogQueue.add).toHaveBeenCalledWith(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_PASSWORD_CHANGED,
      expect.objectContaining({ userId: 'user-1', businessId: 'business-1' }),
    );
    const logged = JSON.stringify(auditLogQueue.add.mock.calls);
    expect(logged).not.toContain(COMMAND.currentPassword);
    expect(logged).not.toContain(COMMAND.newPassword);
  });

  it('queues an email telling the user their password was changed', async () => {
    await useCase.execute(COMMAND);

    expect(notificationQueue.add).toHaveBeenCalledTimes(1);
    expect(notificationQueue.add).toHaveBeenCalledWith(
      USER_NOTIFICATION_JOBS.PASSWORD_CHANGED,
      {
        email: 'jane@acme.com',
        firstName: 'Jane',
        businessId: 'business-1',
        changedAt: expect.any(String) as string,
      },
    );
  });

  it('still changes the password when the email cannot be queued', async () => {
    notificationQueue.add.mockRejectedValue(new Error('redis down'));

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(true);
    expect(sessionRepository.deleteOthersByUserId).toHaveBeenCalled();
  });

  it('queues the email even when the other sessions cannot be deleted', async () => {
    sessionRepository.deleteOthersByUserId.mockResolvedValue(
      err(DATABASE_DOWN),
    );

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(false);
    expect(notificationQueue.add).toHaveBeenCalledTimes(1);
  });

  it('returns incorrect_password and changes nothing when the current password is wrong', async () => {
    passwordHashingService.compare.mockResolvedValue(false);

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('incorrect_password');
    expectNothingChanged();
  });

  it('returns password_unchanged when the new password is the current one', async () => {
    const result = await useCase.execute({
      ...COMMAND,
      newPassword: COMMAND.currentPassword,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('password_unchanged');
    expectNothingChanged();
  });

  it('returns user_not_found when the user no longer exists', async () => {
    userRepository.findById.mockResolvedValue(ok(null));

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_not_found');
    expectNothingChanged();
  });

  it('keeps the old password when the sessions cannot be read', async () => {
    sessionRepository.findAllByUserId.mockResolvedValue(err(DATABASE_DOWN));

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('infrastructure');
    expectNothingChanged();
  });

  it('keeps every session when the new password cannot be saved', async () => {
    userRepository.update.mockResolvedValue(err(DATABASE_DOWN));

    const result = await useCase.execute(COMMAND);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('infrastructure');
    expect(sessionCacheService.removeMany).not.toHaveBeenCalled();
    expect(sessionRepository.deleteOthersByUserId).not.toHaveBeenCalled();
    expect(notificationQueue.add).not.toHaveBeenCalled();
  });
});
