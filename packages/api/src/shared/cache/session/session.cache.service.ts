import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Cacheable } from 'cacheable';
import { Session } from '@pikslots/domain';
import type { UserRole } from '@pikslots/domain';
import { hashSessionToken } from 'src/shared/security/session.token';
import { CACHE } from '../cache.tokens';

const SESSION_CACHE_PREFIX = 'session-token:'; // Keyed by the token's hash, never by the session id.

interface SessionCacheRecord {
  id: string;
  tokenHash: string;
  userId: string;
  role: UserRole;
  os: string;
  browser: string;
  country: string;
  businessId: string | null;
  issuedAt: string;
  expiresAt: string;
}

@Injectable()
export class SessionCacheService {
  private readonly logger = new Logger(SessionCacheService.name);

  constructor(@Inject(CACHE) private readonly cache: Cacheable) {}

  async save(session: Session): Promise<void> {
    const ttlMilliseconds = Math.max(
      1000,
      session.expiresAt.getTime() - Date.now(),
    );

    try {
      await this.cache.set(
        this.cacheKey(session.tokenHash),
        {
          id: session.id,
          tokenHash: session.tokenHash,
          userId: session.userId,
          role: session.role,
          os: session.os,
          browser: session.browser,
          country: session.country,
          businessId: session.businessId,
          issuedAt: session.issuedAt.toISOString(),
          expiresAt: session.expiresAt.toISOString(),
        },
        ttlMilliseconds,
      );
    } catch (cause) {
      this.logger.warn(
        `Failed to cache session ${session.id}`,
        cause instanceof Error ? cause.stack : String(cause),
      );
    }
  }

  async remove(session: Session): Promise<void> {
    await this.removeByTokenHash(session.tokenHash, session.id);
  }

  async removeMany(sessions: Session[]): Promise<void> {
    await Promise.all(sessions.map((session) => this.remove(session)));
  }

  /** Drops the session behind a `jid` cookie value, for when only the cookie is at hand. */
  async removeByToken(sessionToken: string): Promise<void> {
    await this.removeByTokenHash(hashSessionToken(sessionToken), 'by token');
  }

  /** Looks a session up by the value of the `jid` cookie. */
  async getByToken(sessionToken: string): Promise<Session | null> {
    const tokenHash = hashSessionToken(sessionToken);

    try {
      const record = await this.cache.get<SessionCacheRecord>(
        this.cacheKey(tokenHash),
      );

      if (!record) return null;

      const session = Session.reconstitute({
        id: record.id,
        tokenHash: record.tokenHash,
        userId: record.userId,
        role: record.role,
        os: record.os,
        browser: record.browser,
        country: record.country,
        businessId: record.businessId,
        issuedAt: new Date(record.issuedAt),
        expiresAt: new Date(record.expiresAt),
      });

      if (session.isExpired()) {
        await this.remove(session);
        return null;
      }

      return session;
    } catch (cause) {
      this.logger.warn(
        'Failed to read session from cache',
        cause instanceof Error ? cause.stack : String(cause),
      );
      return null;
    }
  }

  private async removeByTokenHash(
    tokenHash: string,
    sessionId: string,
  ): Promise<void> {
    try {
      await this.cache.delete(this.cacheKey(tokenHash));
    } catch (cause) {
      this.logger.warn(
        `Failed to delete cached session ${sessionId}`,
        cause instanceof Error ? cause.stack : String(cause),
      );
    }
  }

  private cacheKey(tokenHash: string): string {
    return `${SESSION_CACHE_PREFIX}${tokenHash}`;
  }
}
