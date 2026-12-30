import { Inject, Injectable } from '@nestjs/common';
import type { Cacheable } from 'cacheable';
import { CACHE } from '../cache.tokens';

export const INVITE_MAX_OTP_ATTEMPTS = 5;

const ATTEMPTS_TTL = '5m'; // as long as a code lives in OtpService

/**
 * Cache state for accepting an invite that sits alongside the code itself
 * (which lives in OtpService under `otpKey(userId)`): how many wrong codes
 * were tried against the current one.
 */
@Injectable()
export class InviteOtpCacheService {
  constructor(@Inject(CACHE) private readonly cache: Cacheable) {}

  otpKey(userId: string): string {
    return `invite:otp:${userId}`;
  }

  /** Increments and returns the wrong-guess count for the user's current code. */
  async recordFailedAttempt(userId: string): Promise<number> {
    const key = this.attemptsKey(userId);
    const attempts = ((await this.cache.get<number>(key)) ?? 0) + 1;
    await this.cache.set(key, attempts, ATTEMPTS_TTL);
    return attempts;
  }

  async resetAttempts(userId: string): Promise<void> {
    await this.cache.delete(this.attemptsKey(userId));
  }

  private attemptsKey(userId: string): string {
    return `invite:otp-attempts:${userId}`;
  }
}
