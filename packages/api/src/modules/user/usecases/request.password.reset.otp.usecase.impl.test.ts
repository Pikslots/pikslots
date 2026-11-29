import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { IUserRepository, ok, User } from '@pikslots/domain';
import type { UserStatus } from '@pikslots/domain';
import { RequestPasswordResetOtpUseCaseImpl } from './request.password.reset.otp.usecase.impl';
import { OtpService } from 'src/shared/cache/otp/otp.service';
import { PasswordResetCacheService } from 'src/shared/cache/password-reset/password.reset.cache.service';
import {
  PikslotEmailService,
  type SendEmailOptions,
} from 'src/shared/email/pikslot.email.service';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';

const makeUser = (status: UserStatus): User =>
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

describe('RequestPasswordResetOtpUseCaseImpl', () => {
  let useCase: RequestPasswordResetOtpUseCaseImpl;
  let userRepository: { findByEmail: jest.Mock };
  let otpService: { generate: jest.Mock };
  let passwordResetCache: {
    otpKey: jest.Mock;
    tryStartCooldown: jest.Mock;
    resetAttempts: jest.Mock;
  };
  let emailService: { sendEmail: jest.Mock };

  beforeEach(async () => {
    userRepository = { findByEmail: jest.fn() };
    otpService = { generate: jest.fn().mockResolvedValue('123456') };
    passwordResetCache = {
      otpKey: jest.fn((id: string) => `password-reset:otp:${id}`),
      tryStartCooldown: jest.fn().mockResolvedValue(true),
      resetAttempts: jest.fn().mockResolvedValue(undefined),
    };
    emailService = { sendEmail: jest.fn().mockResolvedValue({ ok: true }) };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        RequestPasswordResetOtpUseCaseImpl,
        { provide: IUserRepository, useValue: userRepository },
        { provide: OtpService, useValue: otpService },
        { provide: PasswordResetCacheService, useValue: passwordResetCache },
        { provide: PikslotEmailService, useValue: emailService },
        {
          provide: getQueueToken(AUDIT_LOG_QUEUE),
          useValue: { add: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(RequestPasswordResetOtpUseCaseImpl);
  });

  it('emails an OTP to an active user', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(makeUser('active')));

    const result = await useCase.execute({ email: ' jane@acme.com ' });

    expect(result.ok).toBe(true);
    expect(userRepository.findByEmail).toHaveBeenCalledWith('jane@acme.com');
    expect(otpService.generate).toHaveBeenCalledWith(
      'password-reset:otp:user-1',
    );
    expect(passwordResetCache.resetAttempts).toHaveBeenCalledWith('user-1');
    const [emailOptions] = emailService.sendEmail.mock.calls[0] as [
      SendEmailOptions<'otp'>,
    ];
    expect(emailOptions.to).toBe('jane@acme.com');
    expect(emailOptions.template).toBe('otp');
    expect(emailOptions.context.otp).toBe('123456');
  });

  it('returns success without sending for an unknown email', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(null));

    const result = await useCase.execute({ email: 'nobody@acme.com' });

    expect(result.ok).toBe(true);
    expect(otpService.generate).not.toHaveBeenCalled();
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it.each<UserStatus>(['invited', 'inactive', 'suspended'])(
    'returns success without sending for a %s user',
    async (status) => {
      userRepository.findByEmail.mockResolvedValue(ok(makeUser(status)));

      const result = await useCase.execute({ email: 'jane@acme.com' });

      expect(result.ok).toBe(true);
      expect(emailService.sendEmail).not.toHaveBeenCalled();
    },
  );

  it('does not send another email during the resend cooldown', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(makeUser('active')));
    passwordResetCache.tryStartCooldown.mockResolvedValue(false);

    const result = await useCase.execute({ email: 'jane@acme.com' });

    expect(result.ok).toBe(true);
    expect(otpService.generate).not.toHaveBeenCalled();
    expect(emailService.sendEmail).not.toHaveBeenCalled();
  });

  it('returns infrastructure error when the email fails to send', async () => {
    userRepository.findByEmail.mockResolvedValue(ok(makeUser('active')));
    emailService.sendEmail.mockResolvedValue({ ok: false });

    const result = await useCase.execute({ email: 'jane@acme.com' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('infrastructure');
  });
});
