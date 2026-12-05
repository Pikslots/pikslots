// ── Props ─────────────────────────────────────────────────────────────────────

import type { WeekDay } from '../shared';
import type { UserRole } from '../user/types';

export interface BreakProps {
  readonly id: string;
  readonly day: WeekDay;
  readonly startTime: string;
  readonly endTime: string;
  readonly userId: string;
  readonly businessId: string;
  // audit
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

// ── Create input ──────────────────────────────────────────────────────────────

export interface CreateBreakInput {
  id: string;
  day: WeekDay;
  startTime: string;
  endTime: string;
  userId: string;
  businessId: string;
  createdBy: string;
}

// ── Update input ──────────────────────────────────────────────────────────────

export interface UpdateBreakInput {
  day?: WeekDay;
  startTime?: string;
  endTime?: string;
  updatedBy: string;
}

// ── Entity ────────────────────────────────────────────────────────────────────

export class Break {
  private readonly props: BreakProps;

  private constructor(props: BreakProps) {
    this.props = props;
  }

  /**
   * Creates a brand-new Break with defaults applied.
   * Use this in application use-cases, never for rehydrating persisted data.
   */
  static create(input: CreateBreakInput): Break {
    const now = new Date();
    return new Break({
      id: input.id,
      day: input.day,
      startTime: input.startTime,
      endTime: input.endTime,
      businessId: input.businessId,
      userId: input.userId,
      createdAt: now,
      createdBy: input.createdBy,
      updatedAt: now,
      updatedBy: input.createdBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    });
  }

  /**
   * Reconstitutes a Break from already-validated data (e.g. a database row).
   * Never call with raw untrusted input.
   */
  static reconstitute(props: BreakProps): Break {
    return new Break(props);
  }

  // ── Business rules ─────────────────────────────────────────────────────────

  /** Roles each role may manage breaks for, besides their own. */
  private static readonly MANAGEABLE_ROLES: Record<UserRole, UserRole[]> = {
    'Platform Owner': ['Business Owner', 'Admin', 'Enhanced', 'Standard', 'No Access'],
    'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
    Admin: ['Enhanced', 'Standard', 'No Access'],
    Enhanced: [],
    Standard: [],
    'No Access': [],
  };

  /**
   * Who may create, update or delete a user's breaks.
   *   Self   → any role except No Access, and only inside their own business
   *   Others → only roles below the caller's own, inside the same business
   *            (Platform Owner: any business, but never another Platform Owner)
   * isPartOfSameBusiness must come from the target user, never from request input.
   */
  private static canChangeBreaks(
    role: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return role !== 'No Access' && isPartOfSameBusiness;
    if (!Break.MANAGEABLE_ROLES[role].includes(targetRole)) return false;
    return role === 'Platform Owner' || isPartOfSameBusiness;
  }

  static canCreateBreak(
    role: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Break.canChangeBreaks(role, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canDeleteBreak(
    role: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Break.canChangeBreaks(role, targetRole, isSelf, isPartOfSameBusiness);
  }

  static canViewBreaks(role: UserRole, isSelf: boolean, isPartOfSameBusiness: boolean): boolean {
    if (role === 'Platform Owner') return true;
    if ((role === 'Business Owner' || role === 'Admin') && isPartOfSameBusiness) return true;
    if (isSelf && (role === 'Enhanced' || role === 'Standard')) return true;
    return false;
  }

  static canUpdateBreak(
    role: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Break.canChangeBreaks(role, targetRole, isSelf, isPartOfSameBusiness);
  }

  // ── Update ─────────────────────────────────────────────────────────────────

  update(input: UpdateBreakInput): Break {
    return new Break({
      ...this.props,
      day: input.day ?? this.props.day,
      startTime: input.startTime ?? this.props.startTime,
      endTime: input.endTime ?? this.props.endTime,
      updatedAt: new Date(),
      updatedBy: input.updatedBy,
    });
  }

  // ── Identity ───────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: Break): boolean {
    return this.props.id === other.props.id;
  }

  // ── Core fields ────────────────────────────────────────────────────────────

  get day(): WeekDay {
    return this.props.day;
  }

  get startTime(): string {
    return this.props.startTime;
  }

  get endTime(): string {
    return this.props.endTime;
  }

  get userId(): string {
    return this.props.userId;
  }

  get businessId(): string {
    return this.props.businessId;
  }

  // ── Audit fields ───────────────────────────────────────────────────────────

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get createdBy(): string {
    return this.props.createdBy;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  get updatedBy(): string {
    return this.props.updatedBy;
  }

  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }

  get deletedBy(): string | null {
    return this.props.deletedBy;
  }

  get isDeleted(): boolean {
    return this.props.isDeleted;
  }
}
