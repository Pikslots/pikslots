import { Test, TestingModule } from '@nestjs/testing';
import { IUserRepository, ok, User } from '@pikslots/domain';
import type { UserStatus } from '@pikslots/domain';
import { VerifyPasswordResetOtpUseCaseImpl } from './verify.password.reset.otp.usecase.impl';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import {
  PASSWORD_RESET_MAX_OTP_ATTEMPTS,
  PasswordResetCacheService,
} from '../../../shared/cache/password-reset/password.reset.cache.service';

const makeUser = (status: UserStatus = 'active'): User =>
  User.create({
    id: 'user-1',
    username: 'jane',
    password: 'hashed',
    businessId: 'business-1',
    name: { firstName: 'Jane', lastName: 'Doe' },
    email: 'jane@acme.com',
    role: 'Standard',
    bookingUrl: 'jane-doe',
    createdBy: 'system',
    status,
  });

describe('VerifyPasswordResetOtpUseCaseImpl', () => {
  let useCase: VerifyPasswordResetOtpUseCaseImpl;
  let userRepository: { findByEmail: jest.Mock };
  let otpService: { verify: jest.Mock; delete: jest.Mock };
  let passwordResetCache: {
    otpKey: jest.Mock;
    recordFailedAttempt: jest.Mock;
    resetAttempts: jest.Mock;
    issueResetToken: jest.Mock;
  };

  beforeEach(async () => {
    userRepository = {
      findByEmail: jest.fn().mockResolvedValue(ok(makeUser())),
    };
    otpService = {
      verify: jest.fn(),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    passwordResetCache = {
      otpKey: jest.fn((id: string) => `password-reset:otp:${id}`),
      recordFailedAttempt: jest.fn().mockResolvedValue(1),
      resetAttempts: jest.fn().mockResolvedValue(undefined),
      issueResetToken: jest.fn().mockResolvedValue('reset-token'),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        VerifyPasswordResetOtpUseCaseImpl,
        { provide: IUserRepository, useValue: userRepository },
        { provide: OtpService, useValue: otpService },
        { provide: PasswordResetCacheService, useValue: passwordResetCache },
      ],
    }).compile();

    useCase = moduleRef.get(VerifyPasswordResetOtpUseCaseImpl);
  });

  it('returns a reset token when the OTP is correct', async () => {
    otpService.verify.mockResolvedValue(true);

    const result = await useCase.execute({
      email: 'jane@acme.com',
      otp: '123456',
    });

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.resetToken).toBe('reset-token');
    expect(otpService.verify).toHaveBeenCalledWith(
      'password-reset:otp:user-1',
      '123456',
    );
    expect(passwordResetCache.issueResetToken).toHaveBeenCalledWith('user-1');
  });

  it('returns invalid_otp and counts the attempt when the OTP is wrong', async () => {
    otpService.verify.mockResolvedValue(false);

    const result = await useCase.execute({
      email: 'jane@acme.com',
      otp: '000000',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_otp');
    expect(passwordResetCache.recordFailedAttempt).toHaveBeenCalledWith(
      'user-1',
    );
    expect(passwordResetCache.issueResetToken).not.toHaveBeenCalled();
  });

  it('invalidates the OTP after too many wrong attempts', async () => {
    otpService.verify.mockResolvedValue(false);
    passwordResetCache.recordFailedAttempt.mockResolvedValue(
      PASSWORD_RESET_MAX_OTP_ATTEMPTS,
    );

    const result = await useCase.execute({
      email: 'jane@acme.com',
      otp: '000000',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('too_many_otp_attempts');
    expect(otpService.delete).toHaveBeenCalledWith('password-reset:otp:user-1');
  });

  it('returns invalid_otp for an unknown email without checking the OTP', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(null));

    const result = await useCase.execute({
      email: 'nobody@acme.com',
      otp: '123456',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_otp');
    expect(otpService.verify).not.toHaveBeenCalled();
  });

  it('returns invalid_otp for a non-active user', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(makeUser('suspended')));

    const result = await useCase.execute({
      email: 'jane@acme.com',
      otp: '123456',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid_otp');
    expect(otpService.verify).not.toHaveBeenCalled();
  });
});
