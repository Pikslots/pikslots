import { HttpStatus, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { SESSION_EXPIRED_MESSAGE } from '@pikslots/shared';
import { SecurityContext } from '../context/security.context';
import { SessionCacheService } from 'src/shared/cache/session/session.cache.service';
import { PikslotsBaseErrorResponse } from 'src/shared/types/base.error.response';

// Supports exact paths ('/users/register') and wildcards ('/users/*', '/foo/*/bar').
const PUBLIC_ROUTES: string[] = [
  '/users/register',
  '/users/login',
  '/users/refresh',
  '/users/invite/request-otp',
  '/users/invite/accept',
  '/users/password/forgot',
  '/users/password/verify-otp',
  '/users/password/reset',
  '/api/*', // swagger docs
  '/users/free-slots/*', // get free slots for the user
  '/users/available-dates/*', // get available dates
  '/public-booking-page/*/booking-details',
  '/public-booking/register',
  '/public-booking-page/*/classes/*', // a class and its bookable sessions
  '/public-booking/class-sessions/register',
  '/public-booking/manage/*', // the "Manage booking" link in a booking email
  '/public-booking-page/*/reviews', // published reviews of a booking page
  '/public-booking-page/*/reviews/request-link', // "Write a review"
  '/public-reviews/*', // the link in a review request email
  '/public-booking-page/*/payment-options', // whether the booking page takes payments
  '/public-payment-transactions/*', // payment status and retry, from the booking page
  '/payment-providers/yookassa/oauth/callback', // YooKassa sends the browser back here
  '/webhooks/yookassa/*', // YooKassa notifications (IP allowlisted)
  '/onboarding/complete', // needs the onboarding key, and only works until the platform owner exists
  '/onboarding/status',
  '/onboarding/verify-key', // the key screen before the onboarding form
  '/health',
];

function isPublicRoute(originalUrl: string): boolean {
  const path = originalUrl.split('?')[0];

  return PUBLIC_ROUTES.some((route) => {
    if (!route.includes('*')) return path === route;
    // trailing wildcard on a fixed prefix: matches the prefix and anything below it
    if (route.endsWith('/*') && !route.slice(0, -2).includes('*')) {
      const prefix = route.slice(0, -2);
      return path === prefix || path.startsWith(prefix + '/');
    }
    // any other wildcard: convert to regex where * matches one path segment
    const regex = new RegExp(
      '^' +
        route.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]+') +
        '$',
    );
    return regex.test(path);
  });
}

@Injectable()
export class SessionVerifcationMiddleware implements NestMiddleware {
  constructor(
    private readonly sessionCacheService: SessionCacheService,
    private readonly securityContext: SecurityContext,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    if (isPublicRoute(req.originalUrl)) return next();

    const jidCookie: unknown = req.cookies?.jid;
    const sessionToken = typeof jidCookie === 'string' ? jidCookie : undefined;

    if (!sessionToken) {
      return res
        .status(HttpStatus.UNAUTHORIZED)
        .json(
          new PikslotsBaseErrorResponse(
            SESSION_EXPIRED_MESSAGE,
            HttpStatus.UNAUTHORIZED,
          ),
        );
    }

    try {
      const session = await this.sessionCacheService.getByToken(sessionToken);

      if (!session) {
        return res
          .status(HttpStatus.UNAUTHORIZED)
          .json(
            new PikslotsBaseErrorResponse(
              SESSION_EXPIRED_MESSAGE,
              HttpStatus.UNAUTHORIZED,
            ),
          );
      }

      this.securityContext.userId = session.userId;
      this.securityContext.role = session.role;
      this.securityContext.businessId = session.businessId;
      this.securityContext.sessionId = session.id;

      next();
    } catch {
      return res
        .status(HttpStatus.UNAUTHORIZED)
        .json(
          new PikslotsBaseErrorResponse(
            SESSION_EXPIRED_MESSAGE,
            HttpStatus.UNAUTHORIZED,
          ),
        );
    }
  }
}
