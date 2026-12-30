import { Global, Module, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../config/env';
import {
  AUTH_RATE_LIMIT,
  EMAIL_RATE_LIMIT,
  INVITE_RESEND_RATE_LIMIT,
  LOGIN_RATE_LIMIT,
} from './rate.limit.decorators';
import { RateLimitGuard } from './rate.limit.guard';
import { RateLimitSettings } from './rate.limit.settings';
import { RedisRateLimitStorage } from './rate.limit.storage';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

@Module({
  providers: [RedisRateLimitStorage],
  exports: [RedisRateLimitStorage],
})
class RateLimitStorageModule {}

/**
 * The limits RateLimitGuard applies. Each one counts per route:
 *   default          every guarded route, per caller
 *   emailPerIp       routes marked @EmailRateLimit(), per caller
 *   emailPerBusiness routes marked @EmailRateLimit(), per business
 *   inviteResendPerMinute, inviteResendPerHour
 *                    the route marked @InviteResendRateLimit(), per invited user
 *   authPerIp        routes marked @AuthRateLimit(), per caller
 *   loginPerAccount  the route marked @LoginRateLimit(), per account email
 */
@Global()
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [RateLimitStorageModule],
      inject: [ConfigService, RedisRateLimitStorage, Reflector],
      useFactory: (
        config: ConfigService<Env, true>,
        storage: RedisRateLimitStorage,
        reflector: Reflector,
      ) => {
        const notAnEmailRoute = (context: ExecutionContext) =>
          !reflector.get<boolean>(EMAIL_RATE_LIMIT, context.getHandler());

        const notInviteResend = (context: ExecutionContext) =>
          !reflector.get<boolean>(
            INVITE_RESEND_RATE_LIMIT,
            context.getHandler(),
          );
        const invitee = (req: Record<string, unknown>) =>
          `invitee:${((req.params ?? {}) as { userId?: string }).userId ?? ''}`;

        return {
          storage,
          throttlers: [
            {
              name: 'default',
              ttl: MINUTE_MS,
              limit: config.get('RATE_LIMIT_PUBLIC_PER_MINUTE', {
                infer: true,
              }),
            },
            {
              name: 'emailPerIp',
              ttl: HOUR_MS,
              limit: config.get('RATE_LIMIT_EMAIL_PER_IP_PER_HOUR', {
                infer: true,
              }),
              skipIf: notAnEmailRoute,
            },
            {
              name: 'emailPerBusiness',
              ttl: HOUR_MS,
              limit: config.get('RATE_LIMIT_EMAIL_PER_BUSINESS_PER_HOUR', {
                infer: true,
              }),
              skipIf: notAnEmailRoute,
              getTracker: (req: Record<string, unknown>) => {
                const { businessSlug } = (req.params ?? {}) as {
                  businessSlug?: string;
                };
                return `business:${(businessSlug ?? '').toLowerCase()}`;
              },
            },
            {
              name: 'authPerIp',
              ttl: MINUTE_MS,
              limit: config.get('RATE_LIMIT_AUTH_PER_IP_PER_MINUTE', {
                infer: true,
              }),
              skipIf: (context: ExecutionContext) =>
                !reflector.get<boolean>(AUTH_RATE_LIMIT, context.getHandler()),
            },
            {
              name: 'loginPerAccount',
              ttl: HOUR_MS,
              limit: config.get('RATE_LIMIT_LOGIN_PER_ACCOUNT_PER_HOUR', {
                infer: true,
              }),
              skipIf: (context: ExecutionContext) =>
                !reflector.get<boolean>(LOGIN_RATE_LIMIT, context.getHandler()),
              getTracker: (req: Record<string, unknown>) => {
                const { email } = (req.body ?? {}) as { email?: unknown }; // not validated yet: the guard runs before the DTO
                return `account:${typeof email === 'string' ? email.trim().toLowerCase() : ''}`;
              },
            },
            {
              name: 'inviteResendPerMinute',
              ttl: MINUTE_MS,
              limit: config.get('RATE_LIMIT_INVITE_RESEND_PER_MINUTE', {
                infer: true,
              }),
              skipIf: notInviteResend,
              getTracker: invitee,
            },
            {
              name: 'inviteResendPerHour',
              ttl: HOUR_MS,
              limit: config.get('RATE_LIMIT_INVITE_RESEND_PER_HOUR', {
                infer: true,
              }),
              skipIf: notInviteResend,
              getTracker: invitee,
            },
          ],
        };
      },
    }),
  ],
  providers: [RateLimitSettings, RateLimitGuard],
  exports: [ThrottlerModule, RateLimitSettings, RateLimitGuard],
})
export class PikslotsRateLimitModule {}
