import { Inject, Injectable } from '@nestjs/common';
import type { CustomerManageBookingAction } from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_CODE_LIMITS } from '@pikslots/shared';
import type { Cacheable } from 'cacheable';
import { CACHE } from '../cache.tokens';
import { OtpService } from '../otp/otp.service';

/** After this many wrong guesses the code is thrown away and a new one is needed. */
export const CUSTOMER_MANAGE_BOOKING_MAX_CODE_ATTEMPTS = 5;

const COOLDOWN_TTL = `${CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.resendCooldownInSeconds}s`;
const ATTEMPTS_TTL = `${CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.expiryInMins}m`;

/**
 * The emailed code a customer types before rescheduling or cancelling from
 * their "Manage booking" link. Each code is for one booking and one action, so
 * a code sent to cancel can't be used to move the booking.
 */
@Injectable()
export class CustomerManageBookingCodeService {
  constructor(
    @Inject(CACHE) private readonly cache: Cacheable,
    private readonly otpService: OtpService,
  ) {}

  /** A new code, or null when one was sent for this booking within the cooldown. */
  async issue(
    bookingId: string,
    action: CustomerManageBookingAction,
  ): Promise<string | null> {
    const cooldownKey = `manage-booking:cooldown:${bookingId}`;

    if (await this.cache.get<boolean>(cooldownKey)) return null;

    await this.cache.set(cooldownKey, true, COOLDOWN_TTL);

    await this.cache.delete(this.attemptsKey(bookingId, action));

    return this.otpService.generate(this.codeKey(bookingId, action));
  }

  /** True once, for the right code; wrong guesses count towards the limit. */
  async consume(
    bookingId: string,
    action: CustomerManageBookingAction,
    code: string,
  ): Promise<boolean> {
    const codeKey = this.codeKey(bookingId, action);

    if (await this.otpService.verify(codeKey, code.trim())) {
      await this.cache.delete(this.attemptsKey(bookingId, action));

      return true;
    }

    const attemptsKey = this.attemptsKey(bookingId, action);

    const attempts = ((await this.cache.get<number>(attemptsKey)) ?? 0) + 1;

    if (attempts >= CUSTOMER_MANAGE_BOOKING_MAX_CODE_ATTEMPTS) {
      await this.otpService.delete(codeKey);

      await this.cache.delete(attemptsKey);
    } else {
      await this.cache.set(attemptsKey, attempts, ATTEMPTS_TTL);
    }
    return false;
  }

  private codeKey(
    bookingId: string,
    action: CustomerManageBookingAction,
  ): string {
    return `manage-booking:code:${bookingId}:${action}`;
  }

  private attemptsKey(
    bookingId: string,
    action: CustomerManageBookingAction,
  ): string {
    return `manage-booking:attempts:${bookingId}:${action}`;
  }
}
