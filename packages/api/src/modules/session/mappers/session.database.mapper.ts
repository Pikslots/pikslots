import type {
  SessionTableInsert,
  SessionTableSelect,
} from '../../../shared/database/schema/session.table';
import { Session } from '@pikslots/domain';

export class SessionPersistenceMapper {
  public persistenceToDomain(row: SessionTableSelect): Session {
    return Session.reconstitute({
      id: row.id,
      tokenHash: row.token_hash,
      userId: row.user_id,
      role: row.role,
      os: row.os,
      browser: row.browser,
      country: row.country,
      businessId: row.business_id,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
    });
  }

  public domainToPersistence(session: Session): SessionTableInsert {
    return {
      id: session.id,
      token_hash: session.tokenHash,
      user_id: session.userId,
      role: session.role,
      os: session.os,
      browser: session.browser,
      country: session.country,
      business_id: session.businessId,
      issued_at: session.issuedAt,
      expires_at: session.expiresAt,
    };
  }
}
