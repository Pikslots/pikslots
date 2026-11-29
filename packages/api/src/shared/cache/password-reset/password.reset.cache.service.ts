import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Cacheable } from 'cacheable';
import { CACHE } from '../cache.tokens';

export const PASSWORD_RESET_OTP_EXPIRY_IN_MINS = 5;
export const PASSWORD_RESET_MAX_OTP_ATTEMPTS = 5;

const RESEND_COOLDOWN_TTL = '60s';
const ATTEMPTS_TTL = `${PASSWORD_RESET_OTP_EXPIRY_IN_MINS}m`;
const RESET_TOKEN_TTL = '10m';

/**
 * Cache state for the forgot-password flow that sits alongside the OTP itself
 * (which lives in OtpService under `otpKey(userId)`).
 */
@Injectable()
export class PasswordResetCacheService {
  constructor(@Inject(CACHE) private readonly cache: Cacheable) {}

  otpKey(userId: string): string {
    return `password-reset:otp:${userId}`;
  }

  /** Returns false if an OTP was sent to this user within the cooldown window. */
  async tryStartCooldown(userId: string): Promise<boolean> {
    const key = `password-reset:cooldown:${userId}`;
    if (await this.cache.get<boolean>(key)) return false;
    await this.cache.set(key, true, RESEND_COOLDOWN_TTL);
    return true;
  }

  /** Increments and returns the wrong-guess count for the user's current OTP. */
  async recordFailedAttempt(userId: string): Promise<number> {
    const key = this.attemptsKey(userId);
    const attempts = ((await this.cache.get<number>(key)) ?? 0) + 1;
    await this.cache.set(key, attempts, ATTEMPTS_TTL);
    return attempts;
  }

  async resetAttempts(userId: string): Promise<void> {
    await this.cache.delete(this.attemptsKey(userId));
  }

  async issueResetToken(userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex');
    await this.cache.set(this.tokenKey(token), userId, RESET_TOKEN_TTL);
    return token;
  }

  /** Single use: returns the userId the token was issued for and deletes it. */
  async consumeResetToken(token: string): Promise<string | null> {
    const key = this.tokenKey(token);
    const userId = await this.cache.get<string>(key);
    if (!userId) return null;
    await this.cache.delete(key);
    return userId;
  }

  private attemptsKey(userId: string): string {
    return `password-reset:attempts:${userId}`;
  }

  private tokenKey(token: string): string {
    return `password-reset:token:${token}`;
  }
}
