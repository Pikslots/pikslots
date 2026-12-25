import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { err, ok } from '@pikslots/domain';
import type {
  CustomerManageBookingLinkInvalidError,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_LINK_EXPIRED_MESSAGE } from '@pikslots/shared';
import * as jwt from 'jsonwebtoken';
import type { Env } from 'src/shared/config/env';

/** A `purpose` no other token carries, so login, invite and review tokens are refused here. */
const CUSTOMER_MANAGE_BOOKING_PURPOSE = 'manage_booking';

/** The link keeps working this long after the booking ends, so a late click explains itself. */
const GRACE_AFTER_END_IN_SECONDS = 24 * 60 * 60;

export interface CustomerManageBookingTokenPayload {
  bookingId: string;
  businessId: string;
  /**
   * The booking's start when the link was sent. Rescheduling changes it, so
   * only the newest email's link still matches the booking.
   */
  bookingStartTime: string;
}

interface SignedCustomerManageBookingToken extends CustomerManageBookingTokenPayload {
  purpose: typeof CUSTOMER_MANAGE_BOOKING_PURPOSE;
}

export const CUSTOMER_MANAGE_BOOKING_LINK_INVALID = (
  reason: CustomerManageBookingLinkInvalidError['reason'],
): CustomerManageBookingLinkInvalidError => ({
  kind: 'customer_manage_booking_link_invalid',
  reason,
  message:
    reason === 'expired'
      ? CUSTOMER_MANAGE_BOOKING_LINK_EXPIRED_MESSAGE
      : 'This booking link is not valid',
  timestamp: new Date(),
});

/**
 * Signs and checks the "Manage booking" link in a customer's booking emails.
 * Customers have no account, so the link proves which booking they're looking
 * at. Acting on it also needs a code sent to their email.
 */
@Injectable()
export class CustomerManageBookingTokenService {
  constructor(private readonly configService: ConfigService<Env, true>) {}

  private get secret(): string {
    return this.configService.getOrThrow('MANAGE_BOOKING_TOKEN_SECRET', {
      infer: true,
    });
  }

  sign(
    payload: CustomerManageBookingTokenPayload & { bookingEndTime: string },
    now: Date = new Date(),
  ): string {
    // a booking that already ended still gets a short-lived link
    const endsAt = Math.max(Date.parse(payload.bookingEndTime), now.getTime());
    const claims: SignedCustomerManageBookingToken & { exp: number } = {
      bookingId: payload.bookingId,
      businessId: payload.businessId,
      bookingStartTime: new Date(payload.bookingStartTime).toISOString(),
      purpose: CUSTOMER_MANAGE_BOOKING_PURPOSE,
      exp: Math.floor(endsAt / 1000) + GRACE_AFTER_END_IN_SECONDS,
    };
    return jwt.sign(claims, this.secret, { algorithm: 'HS256' });
  }

  verify(
    token: string,
  ): Result<
    CustomerManageBookingTokenPayload,
    CustomerManageBookingLinkInvalidError
  > {
    let decoded: string | jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, this.secret, { algorithms: ['HS256'] });
    } catch (error) {
      return err(
        CUSTOMER_MANAGE_BOOKING_LINK_INVALID(
          error instanceof jwt.TokenExpiredError ? 'expired' : 'invalid',
        ),
      );
    }

    if (
      typeof decoded !== 'object' ||
      decoded.purpose !== CUSTOMER_MANAGE_BOOKING_PURPOSE ||
      typeof decoded.bookingId !== 'string' ||
      typeof decoded.businessId !== 'string' ||
      typeof decoded.bookingStartTime !== 'string'
    )
      return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('invalid'));

    return ok({
      bookingId: decoded.bookingId,
      businessId: decoded.businessId,
      bookingStartTime: decoded.bookingStartTime,
    });
  }
}
