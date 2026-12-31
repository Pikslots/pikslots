import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Env } from '../config/env';
import {
  clientIp,
  IpAllowlist,
} from '../../modules/payment-transactions/webhook/ip.allowlist';

/** Whether rate limits are on, and who a request counts against. */
@Injectable()
export class RateLimitSettings {
  enabled: boolean; // read on every request, so the e2e suite can switch limits on for one test
  private readonly trustedProxies: IpAllowlist;

  constructor(config: ConfigService<Env, true>) {
    this.enabled = config.get('RATE_LIMIT_ENABLED', { infer: true });
    this.trustedProxies = new IpAllowlist(
      config.get('TRUSTED_PROXY_IPS', { infer: true }),
    );
  }

  /**
   * The caller's address. X-Forwarded-For is believed only behind one of
   * TRUSTED_PROXY_IPS; without it every request behind a proxy counts as the
   * proxy's own address and shares one limit.
   */
  clientIp(req: Request): string {
    return (
      clientIp(
        req.socket?.remoteAddress,
        req.headers['x-forwarded-for'],
        this.trustedProxies,
      ) ?? 'unknown'
    );
  }
}
