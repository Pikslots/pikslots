import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { IUserRepository, err, ok } from '@pikslots/domain';
import { InviteJwtPayload } from '@pikslots/shared';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { AcceptInviteUseCaseImpl } from './accept.invite.usecase.impl';
import {
  INVITE_MAX_OTP_ATTEMPTS,
  InviteOtpCacheService,
} from '../../../shared/cache/invite/invite.otp.cache.service';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import { PasswordHashingService } from '../../../shared/security/hashing/password.hashing.service';
import { JwtInviteService } from '../../../shared/security/jwt/jwt.invite.service';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

// The fake JwtInviteService reads the payload straight from the token
const tokenFor = (userId: string, jti?: string): string =>
  JSON.stringify({ userId, businessId: 'business-1', jti });

describe('AcceptInviteUseCaseImpl', () => {
  let useCase: AcceptInviteUseCaseImpl;
  let otpService: jest.Mocked<OtpService>;
  let inviteOtpCache: {
    otpKey: jest.Mock;
    recordFailedAttempt: jest.Mock;
    resetAttempts: jest.Mock;
  };

  beforeEach(async () => {
    inviteOtpCache = {
      otpKey: jest.fn((userId: string) => `invite:otp:${userId}`),
      recordFailedAttempt: jest.fn().mockResolvedValue(1),
      resetAttempts: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        AcceptInviteUseCaseImpl,
        PasswordHashingService,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
        {
          provide: OtpService,
          useValue: { verify: jest.fn(), delete: jest.fn() },
        },
        { provide: InviteOtpCacheService, useValue: inviteOtpCache },
        {
          provide: JwtInviteService,
          useValue: {
            verifyInviteToken: jest.fn((token: string) =>
              token === 'bad'
                ? err({
                    kind: 'unauthenticated',
                    message: 'Invite link has expired',
                    timestamp: new Date(),
                  })
                : ok(JSON.parse(token) as InviteJwtPayload),
            ),
          },
        },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(AcceptInviteUseCaseImpl);
    otpService = moduleRef.get(OtpService);
  });

  it('returns success when OTP is valid and user is in invited status', async () => {
    otpService.verify.mockResolvedValue(true);

    const result = await useCase.execute({
      token: tokenFor('user-standard-1'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.message).toBe('success');
    }
  });

  it('returns user_not_found when the userId does not exist', async () => {
    const result = await useCase.execute({
      token: tokenFor('non-existent-id'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('user_not_found');
    }
  });

  it('returns invite_already_accepted when user status is active', async () => {
    // First accept the invite to transition to active
    otpService.verify.mockResolvedValue(true);

    await useCase.execute({
      token: tokenFor('user-enhanced-1'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    // Try to accept again — user is now active
    const result = await useCase.execute({
      token: tokenFor('user-enhanced-1'),
      otp: '123456',
      newPassword: 'AnotherPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('invite_already_accepted');
    }
  });

  it('returns invalid_otp when OTP does not match', async () => {
    otpService.verify.mockResolvedValue(false);

    const result = await useCase.execute({
      token: tokenFor('user-admin-1'),
      otp: '000000',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('invalid_otp');
    }
  });

  it('counts a wrong code against the invited user', async () => {
    otpService.verify.mockResolvedValue(false);

    await useCase.execute({
      token: tokenFor('user-admin-1'),
      otp: '000000',
      newPassword: 'NewPassword123!',
    });

    expect(inviteOtpCache.recordFailedAttempt).toHaveBeenCalledWith(
      'user-admin-1',
    );
    expect(otpService.delete).not.toHaveBeenCalled();
  });

  it('drops the code and returns too_many_otp_attempts at the last allowed wrong guess', async () => {
    otpService.verify.mockResolvedValue(false);
    inviteOtpCache.recordFailedAttempt.mockResolvedValue(
      INVITE_MAX_OTP_ATTEMPTS,
    );

    const result = await useCase.execute({
      token: tokenFor('user-admin-1'),
      otp: '000000',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('too_many_otp_attempts');
    }
    expect(otpService.delete).toHaveBeenCalledWith('invite:otp:user-admin-1');
    expect(inviteOtpCache.resetAttempts).toHaveBeenCalledWith('user-admin-1');
  });

  it('clears the wrong-guess count once the right code is given', async () => {
    otpService.verify.mockResolvedValue(true);

    await useCase.execute({
      token: tokenFor('user-admin-1'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(inviteOtpCache.resetAttempts).toHaveBeenCalledWith('user-admin-1');
    expect(inviteOtpCache.recordFailedAttempt).not.toHaveBeenCalled();
  });

  it('calls otpService.verify with the correct cache key', async () => {
    otpService.verify.mockResolvedValue(false);

    await useCase.execute({
      token: tokenFor('user-no-access-1'),
      otp: '654321',
      newPassword: 'NewPassword123!',
    });

    expect(otpService.verify).toHaveBeenCalledWith(
      'invite:otp:user-no-access-1',
      '654321',
    );
  });

  it('returns unauthorized and checks no code when the token is invalid', async () => {
    const result = await useCase.execute({
      token: 'bad',
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthenticated');
    expect(otpService.verify).not.toHaveBeenCalled();
  });

  it('returns invite_link_replaced and checks no code for a link a resend replaced', async () => {
    otpService.verify.mockResolvedValue(true);

    const result = await useCase.execute({
      token: tokenFor('user-invited-1', 'invite-token-old'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invite_link_replaced');
    expect(otpService.verify).not.toHaveBeenCalled();
  });

  it('accepts the latest link', async () => {
    otpService.verify.mockResolvedValue(true);

    const result = await useCase.execute({
      token: tokenFor('user-invited-1', 'invite-token-current'),
      otp: '123456',
      newPassword: 'NewPassword123!',
    });

    expect(result.ok).toBe(true);
    expect(otpService.verify).toHaveBeenCalledWith(
      'invite:otp:user-invited-1',
      '123456',
    );
  });
});
