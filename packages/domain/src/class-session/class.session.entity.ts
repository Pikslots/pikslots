import type { UserRole } from '../user';
import type { Result } from '../shared/result';
import { err, ok } from '../shared/result';
import type { SeatsExceededError } from './errors';

/**
 * The label that cancels a session: it no longer holds the provider's time,
 * can't be booked, and doesn't block a delete. Every other label is only text.
 */
export const CANCELLED_CLASS_SESSION_LABEL = 'Cancelled';

// ── Props ─────────────────────────────────────────────────────────────────────

/**
 * One scheduled run of a class, with its own list of guests (customers).
 *
 * title / colorCode / cost / durationInMins / seats are copied from the class
 * when the session is created and can then be changed for this session only,
 * so editing or deleting the class never changes existing sessions.
 *
 * Overlaps are allowed on purpose: neither the provider nor a guest is checked
 * against other sessions or bookings.
 */
export interface ClassSessionProps {
  readonly id: string;
  readonly sessionRef: string; // human-readable reference, e.g. "CS3KX9M2P"
  readonly businessId: string;
  readonly classId: string | null; // null once the class itself is deleted
  readonly userId: string; // provider (team member) running the session
  readonly title: string;
  readonly colorCode: string;
  readonly cost: number;
  readonly durationInMins: number;
  readonly seats: number;
  readonly startTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T09:00:00.000Z" */;
  readonly endTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T10:00:00.000Z" */;
  readonly label: string | null;
  readonly notes: string | null;
  readonly videoLink: string | null;
  readonly guestCustomerIds: readonly string[];

  // audit
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

// ── Create / update input ─────────────────────────────────────────────────────

export interface CreateClassSessionInput {
  id: string;
  sessionRef: string;
  businessId: string;
  classId: string;
  userId: string;
  title: string;
  colorCode: string;
  cost: number;
  durationInMins: number;
  seats: number;
  startTime: string;
  endTime: string;
  label?: string | null;
  notes?: string | null;
  videoLink?: string | null;
  guestCustomerIds: string[];
  createdBy: string;
}

export interface UpdateClassSessionInput {
  userId: string;
  cost: number;
  durationInMins: number;
  seats: number;
  startTime: string;
  endTime: string;
  label?: string | null;
  notes?: string | null;
  videoLink?: string | null;
  guestCustomerIds: string[];
  updatedBy: string;
}

// ── Entity ────────────────────────────────────────────────────────────────────

export class ClassSession {
  private readonly props: ClassSessionProps;

  private constructor(props: ClassSessionProps) {
    this.props = props;
  }

  private static assertUtcDatetime(value: string, field: string): void {
    const date = new Date(value);
    if (isNaN(date.getTime()) || !value.endsWith('Z')) {
      throw new Error(
        `${field} must be a valid UTC ISO 8601 datetime string (e.g. "2025-06-16T09:00:00.000Z"), got: "${value}"`,
      );
    }
  }

  private static assertTimeRange(startTime: string, endTime: string): void {
    ClassSession.assertUtcDatetime(startTime, 'startTime');
    ClassSession.assertUtcDatetime(endTime, 'endTime');
    if (new Date(endTime).getTime() <= new Date(startTime).getTime()) {
      throw new Error(`endTime must be after startTime, got: "${startTime}" → "${endTime}"`);
    }
  }

  /** Any spelling of "cancelled" is stored the same way, so a typed one cancels too. */
  private static normalizeLabel(label: string | null): string | null {
    return label && /^cancell?ed$/i.test(label.trim()) ? CANCELLED_CLASS_SESSION_LABEL : label;
  }

  /** Removes duplicate customer ids while keeping the original order. */
  private static uniqueGuests(customerIds: readonly string[]): string[] {
    return [...new Set(customerIds)];
  }

  /**
   * Guests may never outnumber seats. The UI asks the user to raise seats for
   * this session first, so reaching this error means the client skipped that.
   */
  private static checkSeats(guestCount: number, seats: number): Result<void, SeatsExceededError> {
    if (guestCount > seats) {
      return err<SeatsExceededError>({
        kind: 'seats_exceeded',
        message: `This session has ${seats} seat(s) but ${guestCount} guest(s) were added`,
        timestamp: new Date(),
        guests: guestCount,
        seats,
      });
    }
    return ok(undefined);
  }

  /**
   * Creates a brand-new ClassSession with audit defaults applied.
   * Use this in application use-cases, never for rehydrating persisted data.
   */
  static create(input: CreateClassSessionInput): Result<ClassSession, SeatsExceededError> {
    ClassSession.assertTimeRange(input.startTime, input.endTime);

    const guestCustomerIds = ClassSession.uniqueGuests(input.guestCustomerIds);
    const seatsCheck = ClassSession.checkSeats(guestCustomerIds.length, input.seats);
    if (!seatsCheck.ok) return seatsCheck;

    const now = new Date();
    return ok(
      new ClassSession({
        id: input.id,
        sessionRef: input.sessionRef,
        businessId: input.businessId,
        classId: input.classId,
        userId: input.userId,
        title: input.title,
        colorCode: input.colorCode,
        cost: input.cost,
        durationInMins: input.durationInMins,
        seats: input.seats,
        startTime: input.startTime,
        endTime: input.endTime,
        label: ClassSession.normalizeLabel(input.label ?? null),
        notes: input.notes ?? null,
        videoLink: input.videoLink ?? null,
        guestCustomerIds,
        createdAt: now,
        createdBy: input.createdBy,
        updatedAt: now,
        updatedBy: input.createdBy,
        deletedAt: null,
        deletedBy: null,
        isDeleted: false,
      }),
    );
  }

  /**
   * Reconstitutes a ClassSession from already-validated data (e.g. a database row).
   * Never call with raw untrusted input.
   */
  static reconstitute(props: ClassSessionProps): ClassSession {
    return new ClassSession(props);
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  /** The class (and so the title) can't be changed on an existing session. */
  update(input: UpdateClassSessionInput): Result<ClassSession, SeatsExceededError> {
    ClassSession.assertTimeRange(input.startTime, input.endTime);

    const guestCustomerIds = ClassSession.uniqueGuests(input.guestCustomerIds);
    const seatsCheck = ClassSession.checkSeats(guestCustomerIds.length, input.seats);
    if (!seatsCheck.ok) return seatsCheck;

    return ok(
      new ClassSession({
        ...this.props,
        userId: input.userId,
        cost: input.cost,
        durationInMins: input.durationInMins,
        seats: input.seats,
        startTime: input.startTime,
        endTime: input.endTime,
        label:
          input.label !== undefined ? ClassSession.normalizeLabel(input.label) : this.props.label,
        notes: input.notes !== undefined ? input.notes : this.props.notes,
        videoLink: input.videoLink !== undefined ? input.videoLink : this.props.videoLink,
        guestCustomerIds,
        updatedAt: new Date(),
        updatedBy: input.updatedBy,
      }),
    );
  }

  softDelete(deletedBy: string): ClassSession {
    const now = new Date();
    return new ClassSession({
      ...this.props,
      isDeleted: true,
      deletedAt: now,
      deletedBy,
      updatedAt: now,
      updatedBy: deletedBy,
    });
  }

  // ── Queries ─────────────────────────────────────────────────────────────────

  /** True when the start or end time differs from `other` (used to decide on "moved" emails). */
  isRescheduledFrom(other: ClassSession): boolean {
    return this.startTime !== other.startTime || this.endTime !== other.endTime;
  }

  /** Customer ids present on this session but not on `other`. */
  guestsAddedSince(other: ClassSession): string[] {
    const before = new Set(other.guestCustomerIds);
    return this.guestCustomerIds.filter((id) => !before.has(id));
  }

  /** Customer ids present on `other` but no longer on this session. */
  guestsRemovedSince(other: ClassSession): string[] {
    const now = new Set(this.guestCustomerIds);
    return other.guestCustomerIds.filter((id) => !now.has(id));
  }

  /**
   * Whether the session's start time has passed. Guests aren't emailed about a
   * change or deletion then, as for a booking: see `Booking.hasStarted`.
   */
  hasStarted(now: Date = new Date()): boolean {
    return Date.parse(this.props.startTime) <= now.getTime();
  }

  get isCancelled(): boolean {
    return this.props.label === CANCELLED_CLASS_SESSION_LABEL;
  }

  isRunBy(userId: string | null): boolean {
    return this.props.userId === userId;
  }

  // ── Reference creation ──────────────────────────────────────────────────────

  static createUniqueSessionRef(uuid: string): string {
    const randomBits = parseInt(uuid.replace(/-/g, '').slice(16, 23), 16);
    return `CS${randomBits.toString(36).toUpperCase().padStart(7, '0')}`; // e.g. CS3KX9M2P
  }

  // ── Business rules (permissions) ────────────────────────────────────────────
  //
  // Mirrors the booking rules. `isSelf` means "the caller is the session's
  // provider".

  static canCreateClassSession(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    if (callerRole === 'Platform Owner') return true;
    if (
      (callerRole === 'Business Owner' || callerRole === 'Admin' || callerRole === 'Enhanced') &&
      isPartOfSameBusiness
    )
      return true;
    if (callerRole === 'Standard' && isPartOfSameBusiness && isSelf) return true;
    return false;
  }

  static canViewClassSessions(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    return ClassSession.canCreateClassSession(callerRole, isPartOfSameBusiness, isSelf);
  }

  static canEditClassSession(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    return ClassSession.canCreateClassSession(callerRole, isPartOfSameBusiness, isSelf);
  }

  static canDeleteClassSession(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if ((callerRole === 'Business Owner' || callerRole === 'Admin') && isPartOfSameBusiness)
      return true;
    return false;
  }

  // ── Snapshot ────────────────────────────────────────────────────────────────

  toProps(): ClassSessionProps {
    return this.props;
  }

  // ── Identity ────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: ClassSession): boolean {
    return this.props.id === other.props.id;
  }

  // ── Core fields ─────────────────────────────────────────────────────────────

  get sessionRef(): string {
    return this.props.sessionRef;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get classId(): string | null {
    return this.props.classId;
  }
  get userId(): string {
    return this.props.userId;
  }
  get title(): string {
    return this.props.title;
  }
  get colorCode(): string {
    return this.props.colorCode;
  }
  get cost(): number {
    return this.props.cost;
  }
  get durationInMins(): number {
    return this.props.durationInMins;
  }
  get seats(): number {
    return this.props.seats;
  }
  get startTime(): string {
    return this.props.startTime;
  }
  get endTime(): string {
    return this.props.endTime;
  }
  get label(): string | null {
    return this.props.label;
  }
  get notes(): string | null {
    return this.props.notes;
  }
  get videoLink(): string | null {
    return this.props.videoLink;
  }
  get guestCustomerIds(): readonly string[] {
    return this.props.guestCustomerIds;
  }
  get guestCount(): number {
    return this.props.guestCustomerIds.length;
  }

  // ── Audit fields ────────────────────────────────────────────────────────────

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
