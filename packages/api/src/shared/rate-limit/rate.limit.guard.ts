import {
  HttpException,
  HttpStatus,
  Injectable,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { PikslotsBaseErrorResponse } from '../types/base.error.response';
import { RateLimitSettings } from './rate.limit.settings';

export const RATE_LIMITED_MESSAGE = 'Too many attempts. Try again later.';

/**
 * Limits how often one caller can use a route. Put it on public controllers
 * with `@UseGuards(RateLimitGuard)`; the limits come from RateLimitModule.
 * Over the limit the answer is 429 with the usual error body.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly settings: RateLimitSettings,
  ) {
    super(options, storage, reflector);
  }

  protected shouldSkip(_context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(!this.settings.enabled);
  }

  protected getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(this.settings.clientIp(req as unknown as Request));
  }

  protected throwThrottlingException(): Promise<void> {
    throw new HttpException(
      new PikslotsBaseErrorResponse(
        RATE_LIMITED_MESSAGE,
        HttpStatus.TOO_MANY_REQUESTS,
      ),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
