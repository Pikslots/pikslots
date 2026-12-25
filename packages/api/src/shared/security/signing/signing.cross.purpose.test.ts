import type { ConfigService } from '@nestjs/config';
import { ReviewTokenService } from 'src/modules/review/token/review.token.service';
import type { Env } from 'src/shared/config/env';
import { CustomerManageBookingTokenService } from 'src/shared/customer-manage-booking/customer.manage.booking.token.service';
import { JwtInviteService } from '../jwt/jwt.invite.service';
import { testSigningKeys } from './signing.key.testing';

const keys = testSigningKeys(); // every service over one TOKEN_SIGNING_SECRET, the way the app runs
const config = { getOrThrow: () => '7d' } as unknown as ConfigService<
  Env,
  true
>;
const invite = new JwtInviteService(config, keys);
const review = new ReviewTokenService(keys);
const manageBooking = new CustomerManageBookingTokenService(keys);

const ids = { bookingId: 'booking-1', businessId: 'business-1' };

// Each token carries every claim the other services look for, so only the
// key and `purpose` can tell them apart.
const tokens = {
  invite: invite.signInviteToken({
    ...ids,
    userId: 'user-1',
    bookingStartTime: '2030-06-16T15:00:00.000Z',
  }),
  review: review.sign(ids),
  manage_booking: manageBooking.sign({
    ...ids,
    bookingStartTime: '2030-06-16T15:00:00.000Z',
    bookingEndTime: '2030-06-16T15:45:00.000Z',
  }),
};

const verifiers = {
  invite: (token: string) => invite.verifyInviteToken(token).ok,
  review: (token: string) => review.verify(token).ok,
  manage_booking: (token: string) => manageBooking.verify(token).ok,
};

describe('tokens signed for one purpose', () => {
  const cases = Object.keys(tokens).flatMap((signedFor) =>
    Object.keys(verifiers).map((checkedBy) => [signedFor, checkedBy] as const),
  ) as Array<[keyof typeof tokens, keyof typeof verifiers]>;

  it.each(cases)(
    'a %s token checked by the %s service',
    (signedFor, checkedBy) => {
      expect(verifiers[checkedBy](tokens[signedFor])).toBe(
        signedFor === checkedBy,
      );
    },
  );
});
