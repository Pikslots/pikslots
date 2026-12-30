import { User, type UserRole } from '../user';

// _________props___________________________________
export interface SessionProps {
  readonly id: string; // Public id, safe to list. It never signs a request.
  readonly tokenHash: string; // SHA-256 of the token in the `jid` cookie. The token itself is never stored.
  readonly userId: string;
  readonly role: UserRole;
  readonly os: string;
  readonly browser: string;
  readonly country: string;
  readonly businessId: string | null;
  readonly issuedAt: Date;
  readonly expiresAt: Date;
}

// ____createSessionInput____________________________________
export interface CreateSessionInput {
  id: string;
  tokenHash: string;
  userId: string;
  role: UserRole;
  os: string;
  browser: string;
  country: string;
  businessId: string | null;
  issuedAt: Date;
  expiresAt: Date;
}

export class Session {
  private readonly props: SessionProps;

  constructor(props: SessionProps) {
    this.props = props;
  }

  static create(input: CreateSessionInput): Session {
    return new Session({
      id: input.id,
      tokenHash: input.tokenHash,
      userId: input.userId,
      role: input.role,
      os: input.os,
      browser: input.browser,
      country: input.country,
      businessId: input.businessId,
      issuedAt: input.issuedAt,
      expiresAt: input.expiresAt,
    });
  }

  static reconstitute(props: SessionProps): Session {
    return new Session(props);
  }

  // ── Business rules ───────────────────────────────────────────────────────────

  /**
   * Who may see or end a user's sessions.
   *   Self   → always, so everyone can review and sign out their own devices
   *   Others → only roles below the caller's own, inside the same business
   *            (Platform Owner: any business, but never another Platform Owner)
   */
  private static canAccessSessionsOfUser(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return true;
    return User.canManageUser(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canViewSessionsForUser(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Session.canAccessSessionsOfUser(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canRemoveSession(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Session.canAccessSessionsOfUser(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  isExpired(now: Date = new Date()): boolean {
    return this.props.expiresAt.getTime() <= now.getTime();
  }

  // ── Identity ───────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: Session): boolean {
    return this.props.id === other.props.id;
  }

  // _______ core fields ___________________________________________________

  get tokenHash(): string {
    return this.props.tokenHash;
  }
  get userId(): string {
    return this.props.userId;
  }
  get role(): UserRole {
    return this.props.role;
  }
  get os(): string {
    return this.props.os;
  }
  get browser(): string {
    return this.props.browser;
  }
  get country(): string {
    return this.props.country;
  }
  get businessId(): string | null {
    return this.props.businessId;
  }
  get issuedAt(): Date {
    return this.props.issuedAt;
  }
  get expiresAt(): Date {
    return this.props.expiresAt;
  }
}
