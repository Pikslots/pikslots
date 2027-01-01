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

/**
 * Where a booking stands:
 * - `pending`: made, but not confirmed yet. Gets no reminders
 * - `confirmed`: expected to take place
 * - `completed`: the visit took place
 * - `cancelled`: called off. Its time is free again
 * - `no_show`: the customer didn't come. Its time is free again
 */
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
];

/**
 * Who called a booking off:
 * - `customer`: the customer, from their booking link
 * - `team`: a team member, from the dashboard
 */
export type BookingCancelledBy = 'customer' | 'team';

/** Statuses of a booking that no longer holds its time: another booking can take it. */
export const SLOT_FREEING_BOOKING_STATUSES: readonly BookingStatus[] = ['cancelled', 'no_show'];

/** Statuses that say what happened at the visit, so they can't be set before it starts. */
export const AFTER_START_BOOKING_STATUSES: readonly BookingStatus[] = ['completed', 'no_show'];

export const MAX_BOOKING_LENGTH_MINS = 24 * 60; // a booking lasts at most a day
export const MAX_BOOKING_DAYS_AHEAD = 2 * 365; // how far from now a booking can start; past starts are allowed, to record visits after the fact

// ── Props ─────────────────────────────────────────────────────────────────────

export interface BookingProps {
  readonly id: string;
  readonly bookingId: string;
  readonly bookingStartTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T09:00:00.000Z" */;
  readonly bookingEndTime: string /** ISO 8601 UTC datetime string, e.g. "2025-06-16T10:00:00.000Z" */;
  readonly businessId: string;
  readonly serviceSnapshot: ServiceSnapshot;
  readonly status: BookingStatus;
  readonly notes: string | null;
  /** What the customer answered to the business's custom fields when booking online. Empty otherwise. */
  readonly customFieldAnswers: readonly CustomFieldAnswer[];
  readonly termsAcceptedAt?: Date | null; // when the customer accepted the business's terms while booking online; null otherwise
  /**
   * Where the booking's online payment stands; null or left out when it has
   * none. Only the payments module writes it.
   */
  readonly paymentStatus?: BookingPaymentStatus | null;
  readonly cancelledAt?: Date | null; // when the status became cancelled; null or left out while it isn't
  readonly cancelledBy?: BookingCancelledBy | null; // who cancelled it; null on a booking cancelled before this was recorded
  readonly cancelledByUserId?: string | null; // the team member who cancelled it; null when the customer did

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
  status?: BookingStatus; // defaults to 'confirmed'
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
      status: input.status ?? 'confirmed',
      ...(input.status === 'cancelled'
        ? { cancelledAt: now, cancelledBy: 'team' as const, cancelledByUserId: input.createdBy }
        : {}), // recorded as cancelled from the start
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

  /** Whether `status` no longer holds the booking's time. */
  static statusFreesSlot(status: BookingStatus): boolean {
    return SLOT_FREEING_BOOKING_STATUSES.includes(status);
  }

  /**
   * Whether a booking starting at `bookingStartTime` can have `status` now.
   * Completed and No Show say what happened at the visit, so a booking that
   * hasn't started can't have them.
   */
  static canHaveStatus(
    status: BookingStatus,
    bookingStartTime: string,
    now: Date = new Date(),
  ): boolean {
    if (!AFTER_START_BOOKING_STATUSES.includes(status)) return true;
    return Date.parse(bookingStartTime) <= now.getTime();
  }

  /** Whole minutes from `bookingStartTime` to `bookingEndTime`. */
  static lengthInMins(bookingStartTime: string, bookingEndTime: string): number {
    return Math.round((Date.parse(bookingEndTime) - Date.parse(bookingStartTime)) / 60_000);
  }

  /**
   * Why a booking can't have these times, or null when it can: the end must
   * come after the start, the booking can last at most
   * `MAX_BOOKING_LENGTH_MINS`, and it can start at most
   * `MAX_BOOKING_DAYS_AHEAD` days from `now`.
   */
  static timeRangeProblem(
    bookingStartTime: string,
    bookingEndTime: string,
    now: Date = new Date(),
  ): string | null {
    const start = Date.parse(bookingStartTime);
    const end = Date.parse(bookingEndTime);
    if (isNaN(start) || isNaN(end)) return 'The booking needs a valid start and end time';
    if (end <= start) return 'The booking must end after it starts';
    if (end - start > MAX_BOOKING_LENGTH_MINS * 60_000)
      return `A booking can last at most ${MAX_BOOKING_LENGTH_MINS / 60} hours`;
    if (start > now.getTime() + MAX_BOOKING_DAYS_AHEAD * 24 * 60 * 60_000)
      return `A booking can start at most ${MAX_BOOKING_DAYS_AHEAD / 365} years from now`;
    return null;
  }

  /** False once the booking is cancelled or a no-show: its time can be booked again. */
  blocksSlot(): boolean {
    return !Booking.statusFreesSlot(this.props.status);
  }

  isCancelled(): boolean {
    return this.props.status === 'cancelled';
  }

  /**
   * True when this edit confirmed the booking: it is `confirmed` now, and was
   * `pending` or `cancelled` in `previous`. The customer hears of it as they
   * would of a new booking.
   */
  isNewlyConfirmedFrom(previous: Booking): boolean {
    if (this.props.status !== 'confirmed') return false;
    return previous.props.status === 'pending' || previous.props.status === 'cancelled';
  }

  /**
   * Whether the customer can review this booking: it has ended, it hasn't been
   * deleted, and it isn't cancelled or a no-show. A past booking counts as
   * completed whatever else its status says, since nothing sets "completed"
   * on its own.
   */
  isReviewable(now: Date = new Date()): boolean {
    if (this.props.isDeleted) return false;
    if (!this.blocksSlot()) return false;
    return Date.parse(this.props.bookingEndTime) <= now.getTime();
  }

  /**
   * Whether the booking's start time has passed. The customer isn't emailed
   * about a booking that is made or deleted after it started: that is the
   * business keeping its records, not news for them.
   */
  hasStarted(now: Date = new Date()): boolean {
    return Date.parse(this.props.bookingStartTime) <= now.getTime();
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  update(input: {
    bookingStartTime: string;
    bookingEndTime: string;
    serviceId: string;
    customerId: string;
    userId: string;
    updatedBy: string;
    status?: BookingStatus; // left out, the status is kept
    notes?: string | null;
    /** The new service's details, when the service changed. Left out, the old snapshot is kept. */
    serviceSnapshot?: ServiceSnapshot;
  }): Booking {
    Booking.assertUtcDatetime(input.bookingStartTime, 'bookingStartTime');
    Booking.assertUtcDatetime(input.bookingEndTime, 'bookingEndTime');
    const now = new Date();
    const status = input.status ?? this.props.status;
    return new Booking({
      ...this.props,
      ...this.cancellationAfter(status, now, input.updatedBy),
      bookingStartTime: input.bookingStartTime,
      bookingEndTime: input.bookingEndTime,
      serviceId: input.serviceId,
      serviceSnapshot: input.serviceSnapshot ?? this.props.serviceSnapshot,
      customerId: input.customerId,
      userId: input.userId,
      status,
      notes: input.notes !== undefined ? input.notes : this.props.notes,
      updatedAt: now,
      updatedBy: input.updatedBy,
    });
  }

  /**
   * Who cancelled the booking and when, once a team member's edit leaves it
   * with `status`: recorded when the edit cancels it, kept while it stays
   * cancelled, and cleared when it is made active again.
   */
  private cancellationAfter(
    status: BookingStatus,
    now: Date,
    userId: string,
  ): Pick<BookingProps, 'cancelledAt' | 'cancelledBy' | 'cancelledByUserId'> {
    if (status !== 'cancelled')
      return { cancelledAt: null, cancelledBy: null, cancelledByUserId: null };
    if (this.props.status === 'cancelled')
      return {
        cancelledAt: this.props.cancelledAt ?? null,
        cancelledBy: this.props.cancelledBy ?? null,
        cancelledByUserId: this.props.cancelledByUserId ?? null,
      };
    return { cancelledAt: now, cancelledBy: 'team', cancelledByUserId: userId };
  }

  /**
   * The customer calls the booking off from their booking link. It is kept,
   * and its time is free again. A team member cancels by setting the status
   * in `update`.
   */
  cancelByCustomer(): Booking {
    const now = new Date();
    return new Booking({
      ...this.props,
      status: 'cancelled',
      cancelledAt: now,
      cancelledBy: 'customer',
      cancelledByUserId: null,
      updatedAt: now,
      updatedBy: this.props.customerId, // the customer is the actor, as on bookings they make on the public page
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
   * changes a customer is emailed about. Notes and customer edits are not, and a
   * status edit is told apart by `isCancelled` and `isNewlyConfirmedFrom`.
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
      now.status === before.status &&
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
  get status(): BookingStatus {
    return this.props.status;
  }
  get notes(): string | null {
    return this.props.notes;
  }

  get cancelledAt(): Date | null {
    return this.props.cancelledAt ?? null;
  }
  get cancelledBy(): BookingCancelledBy | null {
    return this.props.cancelledBy ?? null;
  }
  get cancelledByUserId(): string | null {
    return this.props.cancelledByUserId ?? null;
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
