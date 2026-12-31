import { Inject, Injectable } from '@nestjs/common';
import {
  IUserRepository,
  InfrastructureError,
  Result,
  err,
  ok,
} from '@pikslots/domain';
import type {
  InvalidOtpError,
  TooManyOtpAttemptsError,
  UserRepository,
  VerifyPasswordResetOtpCommand,
  VerifyPasswordResetOtpUseCase,
} from '@pikslots/domain';
import { OtpService } from '../../../shared/cache/otp/otp.service';
import {
  PASSWORD_RESET_MAX_OTP_ATTEMPTS,
  PasswordResetCacheService,
} from '../../../shared/cache/password-reset/password.reset.cache.service';

const INVALID_OTP_ERROR = (): InvalidOtpError => ({
  kind: 'invalid_otp',
  message: 'The code you entered is incorrect or has expired.',
  timestamp: new Date(),
});

@Injectable()
export class VerifyPasswordResetOtpUseCaseImpl implements VerifyPasswordResetOtpUseCase {
  constructor(
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly otpService: OtpService,
    private readonly passwordResetCache: PasswordResetCacheService,
  ) {}

  async execute(
    command: VerifyPasswordResetOtpCommand,
  ): Promise<
    Result<
      { resetToken: string },
      InvalidOtpError | TooManyOtpAttemptsError | InfrastructureError
    >
  > {
    const findResult = await this.userRepository.findByEmail(
      command.email.trim(),
    );

    if (!findResult.ok) {
      if (findResult.error.kind === 'user_not_found')
        return err(INVALID_OTP_ERROR());
      return err(findResult.error);
    }

    const user = findResult.value;

    // Same error as a wrong code, so unknown emails are indistinguishable
    if (!user || user.isDeleted || user.status !== 'active') {
      return err(INVALID_OTP_ERROR());
    }

    const otpKey = this.passwordResetCache.otpKey(user.id);
    const otpValid = await this.otpService.verify(otpKey, command.otp);

    if (!otpValid) {
      const attempts = await this.passwordResetCache.recordFailedAttempt(
        user.id,
      );

      if (attempts >= PASSWORD_RESET_MAX_OTP_ATTEMPTS) {
        await this.otpService.delete(otpKey);
        await this.passwordResetCache.resetAttempts(user.id);
        return err<TooManyOtpAttemptsError>({
          kind: 'too_many_otp_attempts',
          message: 'Too many incorrect attempts. Please request a new code.',
          timestamp: new Date(),
        });
      }

      return err(INVALID_OTP_ERROR());
    }

    await this.passwordResetCache.resetAttempts(user.id);

    const resetToken = await this.passwordResetCache.issueResetToken(user.id);

    return ok({ resetToken });
  }
}
