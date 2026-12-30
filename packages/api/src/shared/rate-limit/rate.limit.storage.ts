import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ThrottlerStorage } from '@nestjs/throttler';
import Redis from 'ioredis';
import type { Env } from '../config/env';

/** What ThrottlerStorage.increment returns; the package doesn't export the type from its root in every version. */
interface RateLimitRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

// Counts the hit and starts the window on the first one, in one step so two
// API instances can't both see "first hit". Returns the count and the
// milliseconds left in the window.
const HIT = `
local hits = redis.call('INCR', KEYS[1])
local left = redis.call('PTTL', KEYS[1])
if hits == 1 or left < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  left = tonumber(ARGV[1])
end
return { hits, left }
`;

/**
 * Keeps rate limit counters in Redis, so a limit holds across API instances.
 * A fixed window: the count starts on the first request and is dropped when
 * the window ends. A caller over the limit is refused until then.
 */
@Injectable()
export class RedisRateLimitStorage
  implements ThrottlerStorage, OnModuleDestroy
{
  private readonly logger = new Logger(RedisRateLimitStorage.name);
  private readonly redis: Redis;

  constructor(config: ConfigService<Env, true>) {
    this.redis = new Redis({
      host: config.get('REDIS_HOST', { infer: true }),
      port: config.get('REDIS_PORT', { infer: true }),
      password: config.get('REDIS_PASSWORD', { infer: true }),
      db: config.get('REDIS_DB', { infer: true }),
      lazyConnect: true, // no connection until the first limited request
    });
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    _blockDuration: number,
    throttlerName: string,
  ): Promise<RateLimitRecord> {
    try {
      const [hits, left] = (await this.redis.eval(
        HIT,
        1,
        `rate-limit:${throttlerName}:${key}`,
        ttl,
      )) as [number, number];
      const seconds = Math.ceil(left / 1000);
      return {
        totalHits: hits,
        timeToExpire: seconds,
        isBlocked: hits > limit,
        timeToBlockExpire: seconds,
      };
    } catch (cause) {
      // A Redis hiccup must not take the public pages down: let the request through.
      this.logger.warn(`Rate limit not counted: ${String(cause)}`);
      return {
        totalHits: 0,
        timeToExpire: 0,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }
  }

  onModuleDestroy(): void {
    this.redis.disconnect(); // closes the socket at once; safe when it never connected
  }
}
