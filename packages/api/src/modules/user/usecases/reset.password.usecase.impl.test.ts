import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ISessionRepository,
  IUserRepository,
  ok,
  User,
} from '@pikslots/domain';
import { ResetPasswordUseCaseImpl } from './reset.password.usecase.impl';
import { PasswordResetCacheService } from '../../../shared/cache/password-reset/password.reset.cache.service';
import { SessionCacheService } from '../../../shared/cache/session/session.cache.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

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

describe('ResetPasswordUseCaseImpl', () => {
  let useCase: ResetPasswordUseCaseImpl;
  let userRepository: { findById: jest.Mock; update: jest.Mock };
  let sessionRepository: {
    findAllByUserId: jest.Mock;
    deleteAllByUserId: jest.Mock;
  };
  let sessionCacheService: { removeMany: jest.Mock };
  let passwordResetCache: { consumeResetToken: jest.Mock };

  beforeEach(async () => {
    userRepository = {
      findById: jest.fn().mockResolvedValue(ok(makeUser())),
      update: jest.fn().mockResolvedValue(ok(undefined)),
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
    passwordResetCache = {
      consumeResetToken: jest.fn().mockResolvedValue('user-1'),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ResetPasswordUseCaseImpl,
        { provide: IUserRepository, useValue: userRepository },
        { provide: ISessionRepository, useValue: sessionRepository },
        { provide: SessionCacheService, useValue: sessionCacheService },
        { provide: PasswordResetCacheService, useValue: passwordResetCache },
        {
          provide: PasswordHashingService,
          useValue: { hash: jest.fn().mockResolvedValue('new-hash') },
        },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(ResetPasswordUseCaseImpl);
  });

  it('updates the password and removes every session', async () => {
    const result = await useCase.execute({
      resetToken: 'reset-token',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(true);
    expect(passwordResetCache.consumeResetToken).toHaveBeenCalledWith(
      'reset-token',
    );
    const [updated] = userRepository.update.mock.calls[0] as [User];
    expect(updated.password).toBe('new-hash');
    expect(sessionCacheService.removeMany).toHaveBeenCalledWith([
      { id: 'session-1' },
      { id: 'session-2' },
    ]);
    expect(sessionRepository.deleteAllByUserId).toHaveBeenCalledWith('user-1');
  });

  it('returns invalid_reset_token when the token is unknown or used', async () => {
    passwordResetCache.consumeResetToken.mockResolvedValue(null);

    const result = await useCase.execute({
      resetToken: 'bad',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_reset_token');
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('returns user_not_found when the user no longer exists', async () => {
    userRepository.findById.mockResolvedValue(ok(null));

    const result = await useCase.execute({
      resetToken: 'reset-token',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_not_found');
    expect(userRepository.update).not.toHaveBeenCalled();
  });
});
