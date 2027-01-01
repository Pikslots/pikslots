import type { UserRole } from '../user';

export const MAX_TIMEOFF_DAYS = 366; // one entry covers at most a year; a longer absence is a recurring entry or several

// _________props___________________________________
export interface TimeoffProps {
  readonly id: string;
  readonly title: string;
  readonly userId: string;
  readonly businessId: string;
  readonly startDateTime: string; // iso 8601 date time string in utc only
  readonly endDateTime: string; // iso 8601 date time string in utc only
  readonly allDay: boolean; // iso 8601 date time string in utc only
  readonly timeZone: string;
  readonly recurrence: string | null;
  // audit
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

// ____createTimeoffInput____________________________________
export interface CreateTimeoffInput {
  id: string;
  title: string;
  userId: string;
  businessId: string;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
  allDay: boolean;
  recurrence: string | null;
  createdBy: string;
  updatedBy: string;
}

export class Timeoff {
  private readonly props: TimeoffProps;
  constructor(props: TimeoffProps) {
    this.props = props;
  }

  /**
   * Why a time off can't have these times, or null when it can: both must be
   * valid date-times, the time off can last at most `MAX_TIMEOFF_DAYS`, and
   * it must end after it starts. An all-day time off ends at the start of its
   * last day, so one that is a single day starts and ends at the same time.
   */
  static timeRangeProblem(
    startDateTime: string,
    endDateTime: string,
    allDay: boolean,
  ): string | null {
    const start = Date.parse(startDateTime);
    const end = Date.parse(endDateTime);
    if (isNaN(start) || isNaN(end)) return 'The time off needs a valid start and end';
    if (allDay ? end < start : end <= start) return 'The time off must end after it starts';
    if (end - start > MAX_TIMEOFF_DAYS * 24 * 60 * 60_000)
      return `A time off can last at most ${MAX_TIMEOFF_DAYS} days`;
    return null;
  }

  static create(input: CreateTimeoffInput) {
    const now = new Date();
    return new Timeoff({
      id: input.id,
      title: input.title,
      userId: input.userId,
      businessId: input.businessId,
      startDateTime: input.startDateTime,
      endDateTime: input.endDateTime,
      recurrence: input.recurrence,
      timeZone: input.timeZone,
      allDay: input.allDay,
      createdAt: now,
      createdBy: input.createdBy,
      updatedAt: now,
      updatedBy: input.updatedBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    });
  }
  static reconstitute(props: TimeoffProps): Timeoff {
    return new Timeoff(props);
  }

  /** Roles each role may manage timeoffs for, besides their own. */
  private static readonly MANAGEABLE_ROLES: Record<UserRole, UserRole[]> = {
    'Platform Owner': ['Business Owner', 'Admin', 'Enhanced', 'Standard', 'No Access'],
    'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
    Admin: ['Enhanced', 'Standard', 'No Access'],
    Enhanced: [],
    Standard: [],
    'No Access': [],
  };

  /**
   * Who may create, update or delete a user's timeoffs.
   *   Self   → any role except No Access, and only inside their own business
   *   Others → only roles below the caller's own, inside the same business
   *            (Platform Owner: any business, but never another Platform Owner)
   * isPartOfSameBusiness must come from the target user, never from request input.
   */
  private static canChangeTimeoffs(
    role: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    if (isSelf) return role !== 'No Access' && isPartOfSameBusiness;
    if (!Timeoff.MANAGEABLE_ROLES[role].includes(targetRole)) return false;
    return role === 'Platform Owner' || isPartOfSameBusiness;
  }

  static canCreateTimeoff(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Timeoff.canChangeTimeoffs(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }
  static canViewTimeoff(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    if (callerRole === 'Platform Owner') return true;
    if ((callerRole === 'Business Owner' || callerRole === 'Admin') && isPartOfSameBusiness)
      return true;
    if ((callerRole == 'Enhanced' || callerRole == 'Standard') && isPartOfSameBusiness && isSelf)
      return true;

    // No access
    return false;
  }

  static canUpdateTimeoff(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Timeoff.canChangeTimeoffs(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }
  static canDeleteTimeoff(
    callerRole: UserRole,
    targetRole: UserRole,
    isSelf: boolean,
    isPartOfSameBusiness: boolean,
  ): boolean {
    return Timeoff.canChangeTimeoffs(callerRole, targetRole, isSelf, isPartOfSameBusiness);
  }

  // ___Mutution methods__________________________________________________
  update(input: {
    title: string;
    startDateTime: string;
    endDateTime: string;
    allDay: boolean;
    timeZone: string;
    recurrence: string | null;
    updatedBy: string;
    updatedAt: Date;
  }): Timeoff {
    return new Timeoff({
      ...this.props,
      title: input.title,
      startDateTime: input.startDateTime,
      endDateTime: input.endDateTime,
      allDay: input.allDay,
      timeZone: input.timeZone,
      recurrence: input.recurrence || null,
      updatedBy: input.updatedBy,
      updatedAt: input.updatedAt,
    });
  }

  // ── Identity ───────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: Timeoff): boolean {
    return this.props.id === other.props.id;
  }

  // _______ core fields ___________________________________________________

  get title(): string {
    return this.props.title;
  }
  get userId(): string {
    return this.props.userId;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get startDateTime(): string {
    return this.props.startDateTime;
  }
  get endDateTime(): string {
    return this.props.endDateTime;
  }
  get recurrence(): string | null {
    return this.props.recurrence;
  }
  get allDay(): boolean {
    return this.props.allDay;
  }
  get timeZone(): string {
    return this.props.timeZone;
  }

  // _________Audit fields _______________________________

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
