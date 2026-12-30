import type { UserRole } from '../user';
import type { CustomFieldAnswer } from '../business/value-objects/booking.vo';
import type { BookingPaymentStatus } from '../payment-transactions/types';

// --- Types
export interface ServiceSnapshot {
  readonly title: string;
  readonly durationInMins: number;
  readonly cost: number;
  readonly colorCode: string;
}

// ── Props ─────────────────────────────────────────────────────────────────────

export interface BookingProps {
  readonly id: string;
  readonly bookingId: string;
  readonly bookingStartTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T09:00:00.000Z" */;
  readonly bookingEndTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T10:00:00.000Z" */;
  readonly businessId: string;
  readonly serviceSnapshot: ServiceSnapshot;
  readonly label: string | null;
  readonly notes: string | null;
  /** What the customer answered to the business's custom fields when booking online. Empty otherwise. */
  readonly customFieldAnswers: readonly CustomFieldAnswer[];
  readonly termsAcceptedAt?: Date | null; // when the customer accepted the business's terms while booking online; null otherwise
  /**
   * Where the booking's online payment stands; null or left out when it has
   * none. Only the payments module writes it.
   */
  readonly paymentStatus?: BookingPaymentStatus | null;

  //relations
  readonly customerId: string;
  readonly serviceId: string;
  readonly userId: string | null;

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

export interface CreateBookingInput {
  id: string;
  bookingId: string;
  bookingStartTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T09:00:00.000Z" */;
  bookingEndTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T10:00:00.000Z" */;
  businessId: string;
  serviceId: string;
  userId: string | null;
  serviceSnapshot: ServiceSnapshot;
  customerId: string;
  createdBy: string;
  label?: string | null;
  notes?: string | null;
  customFieldAnswers?: readonly CustomFieldAnswer[];
  termsAcceptedAt?: Date | null;
}

// ── Entity ────────────────────────────────────────────────────────────────────

export class Booking {
  private readonly props: BookingProps;

  private constructor(props: BookingProps) {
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

  /**
   * Creates a brand-new Booking with audit defaults applied.
   * Use this in application use-cases, never for rehydrating persisted data.
   */
  static create(input: CreateBookingInput): Booking {
    Booking.assertUtcDatetime(input.bookingStartTime, 'bookingStartTime');
    Booking.assertUtcDatetime(input.bookingEndTime, 'bookingEndTime');
    const now = new Date();
    return new Booking({
      id: input.id,
      bookingId: input.bookingId,
      bookingStartTime: input.bookingStartTime,
      bookingEndTime: input.bookingEndTime,
      businessId: input.businessId,
      serviceId: input.serviceId,
      userId: input.userId,
      serviceSnapshot: input.serviceSnapshot,
      customerId: input.customerId,
      label: input.label ?? null,
      notes: input.notes ?? null,
      customFieldAnswers: input.customFieldAnswers ?? [],
      termsAcceptedAt: input.termsAcceptedAt ?? null,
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
   * Reconstitutes a Booking from already-validated data (e.g. a database row).
   * Never call with raw untrusted input.
   */
  static reconstitute(props: BookingProps): Booking {
    return new Booking(props);
  }

  // ── Business rules ──────────────────────────────────────────────────────────

  /**
   * Labels of a visit that didn't take place, as `Booking.labelKey` gives them.
   * A booking with one of these can't be reviewed.
   */
  static readonly NOT_REVIEWABLE_LABEL_KEYS: readonly string[] = [
    'cancelled',
    'canceled',
    'noshow',
  ];

  /** A label in lower case with only its letters, so "No Show", "no-show" and "no_show" are one key. */
  static labelKey(label: string | null): string {
    return (label ?? '').toLowerCase().replace(/[^a-z]/g, '');
  }

  /**
   * Whether the customer can review this booking: it has ended, it hasn't been
   * deleted, and it isn't labelled Cancelled or No Show. A past booking counts
   * as completed whatever else its label says, since nothing sets "Completed"
   * on its own.
   */
  isReviewable(now: Date = new Date()): boolean {
    if (this.props.isDeleted) return false;
    if (Booking.NOT_REVIEWABLE_LABEL_KEYS.includes(Booking.labelKey(this.props.label)))
      return false;
    return Date.parse(this.props.bookingEndTime) <= now.getTime();
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  update(input: {
    bookingStartTime: string;
    bookingEndTime: string;
    serviceId: string;
    customerId: string;
    userId: string;
    updatedBy: string;
    label?: string | null;
    notes?: string | null;
    /** The new service's details, when the service changed. Left out, the old snapshot is kept. */
    serviceSnapshot?: ServiceSnapshot;
  }): Booking {
    Booking.assertUtcDatetime(input.bookingStartTime, 'bookingStartTime');
    Booking.assertUtcDatetime(input.bookingEndTime, 'bookingEndTime');
    return new Booking({
      ...this.props,
      bookingStartTime: input.bookingStartTime,
      bookingEndTime: input.bookingEndTime,
      serviceId: input.serviceId,
      serviceSnapshot: input.serviceSnapshot ?? this.props.serviceSnapshot,
      customerId: input.customerId,
      userId: input.userId,
      label: input.label !== undefined ? input.label : this.props.label,
      notes: input.notes !== undefined ? input.notes : this.props.notes,
      updatedAt: new Date(),
      updatedBy: input.updatedBy,
    });
  }

  softDelete(deletedBy: string): Booking {
    return new Booking({
      ...this.props,
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy,
      updatedAt: new Date(),
      updatedBy: deletedBy,
    });
  }

  /**
   * True when the time, service or team member differs from `previous`: the
   * changes a customer is emailed about. Label, notes and customer edits are not.
   *
   * Times are compared as instants, not as strings.
   */
  hasCustomerFacingChangesFrom(previous: Booking): boolean {
    const sameInstant = (a: string, b: string) => Date.parse(a) === Date.parse(b);
    return (
      !sameInstant(this.props.bookingStartTime, previous.props.bookingStartTime) ||
      !sameInstant(this.props.bookingEndTime, previous.props.bookingEndTime) ||
      this.props.serviceId !== previous.props.serviceId ||
      this.props.userId !== previous.props.userId
    );
  }

  /**
   * True when the edit only changed this booking's price and/or duration. Such
   * edits are bookkeeping, so nobody is emailed about them.
   */
  changedOnlyPriceOrDurationFrom(previous: Booking): boolean {
    const sameInstant = (a: string, b: string) => Date.parse(a) === Date.parse(b);
    const now = this.props;
    const before = previous.props;
    const priceOrDurationChanged =
      now.serviceSnapshot.cost !== before.serviceSnapshot.cost ||
      now.serviceSnapshot.durationInMins !== before.serviceSnapshot.durationInMins;
    const nothingElseChanged =
      sameInstant(now.bookingStartTime, before.bookingStartTime) &&
      sameInstant(now.bookingEndTime, before.bookingEndTime) &&
      now.serviceId === before.serviceId &&
      now.customerId === before.customerId &&
      now.userId === before.userId &&
      now.label === before.label &&
      now.notes === before.notes;
    return priceOrDurationChanged && nothingElseChanged;
  }

  // ── Booking Id Creation ──────────────────────────────────────────────────────────────

  static createUniqueBookingId(uuid: string) {
    const randomBits = parseInt(uuid.replace(/-/g, '').slice(16, 23), 16);
    return `BK${randomBits.toString(36).toUpperCase().padStart(7, '0')}`; // e.g. BK3KX9M2P
  }

  // ── Snapshot ──────────────────────────────────────────────────────────────

  toProps(): BookingProps {
    return this.props;
  }

  // ── Identity ────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: Booking): boolean {
    return this.props.id === other.props.id;
  }

  // -- Business Rules
  //
  static canRegisterBooking(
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

    if (isPartOfSameBusiness && isSelf && callerRole === 'Standard') return true;

    // No acess
    return false;
  }

  static canViewBookings(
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

    if (isPartOfSameBusiness && isSelf && callerRole === 'Standard') return true;

    return false;
  }

  static canEditBooking(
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

    if (isPartOfSameBusiness && isSelf && callerRole === 'Standard') return true;

    // No acess
    return false;
  }

  static canDeleteBooking(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    if (callerRole === 'Platform Owner') return true;

    if ((callerRole === 'Business Owner' || callerRole === 'Admin') && isPartOfSameBusiness)
      return true;

    // No acess
    return false;
  }

  static canViewSelfBookings(
    callerRole: UserRole,
    isPartOfSameBusiness: boolean,
    isSelf: boolean,
  ): boolean {
    if (isPartOfSameBusiness && isSelf && callerRole === 'Standard') return true;
    return false;
  }

  public isBookedForUser(userId: string | null) {
    return this.userId === userId;
  }

  // ── Core fields ─────────────────────────────────────────────────────────────

  get bookingId(): string {
    return this.props.bookingId;
  }
  get bookingStartTime(): string {
    return this.props.bookingStartTime;
  }
  get bookingEndTime(): string {
    return this.props.bookingEndTime;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get serviceId(): string {
    return this.props.serviceId;
  }
  get customerId(): string {
    return this.props.customerId;
  }
  get serviceSnapshot(): ServiceSnapshot {
    return this.props.serviceSnapshot;
  }
  get userId(): string | null {
    return this.props.userId;
  }
  get label(): string | null {
    return this.props.label;
  }
  get notes(): string | null {
    return this.props.notes;
  }

  get paymentStatus(): BookingPaymentStatus | null {
    return this.props.paymentStatus ?? null;
  }

  get customFieldAnswers(): readonly CustomFieldAnswer[] {
    return this.props.customFieldAnswers;
  }

  get termsAcceptedAt(): Date | null {
    return this.props.termsAcceptedAt ?? null;
  }
  // ── Audit fields ─────────────────────────────────────────────────────────────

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
