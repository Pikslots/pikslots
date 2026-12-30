import type { Result } from '../../shared/result';
import type { FullName, InfrastructureError } from '../../shared';
import type {
  AlreadyJoinedClassSessionError,
  ClassSessionConflictError,
  ClassSessionFullError,
  ClassSessionNotFoundError,
} from '../errors';
import type { ClassSession } from '../class.session.entity';
import type { CustomFieldAnswer } from '../../business/value-objects/booking.vo';

/** Display data for one guest on a session (joined from customers). */
export interface ClassSessionGuestSummary {
  customerId: string;
  /** The guest's own booking reference, e.g. "BK3KX9M2P". */
  bookingRef: string;
  fullName: FullName;
  email: string | null;
  profileImageUrl: string | null;
  /** What the guest answered to the custom fields when booking online. Empty for guests added by staff. */
  customFieldAnswers: CustomFieldAnswer[];
}

export interface ClassSessionRepository {
  /**
   * Inserts the session and its guests in one transaction. Checking that the
   * provider is free and saving are one step: of two sessions or bookings for
   * the same time arriving together, one is saved and the other gets a conflict.
   */
  save(
    session: ClassSession,
  ): Promise<Result<void, ClassSessionConflictError | InfrastructureError>>;
  /** Updates the session and replaces its guest list in one transaction. */
  update(
    session: ClassSession,
  ): Promise<Result<void, ClassSessionNotFoundError | InfrastructureError>>;
  /**
   * As `update`, for a session that moves to another time or provider: the
   * provider's time is checked in the same transaction, as in `save`.
   */
  updateIfFree(
    session: ClassSession,
  ): Promise<
    Result<void, ClassSessionNotFoundError | ClassSessionConflictError | InfrastructureError>
  >;
  findById(id: string): Promise<Result<ClassSession | null, InfrastructureError>>;
  /** Sessions overlapping [startDateTime, endDateTime), optionally for one provider. */
  findAllByBusiness(
    businessId: string,
    startDateTime: string,
    endDateTime: string,
    userId?: string,
  ): Promise<Result<ClassSession[], InfrastructureError>>;
  /** Every session the customer is a guest on, oldest first. */
  findAllByBusinessForCustomer(
    businessId: string,
    customerId: string,
  ): Promise<Result<ClassSession[], InfrastructureError>>;
  findGuestSummaries(
    sessionId: string,
  ): Promise<Result<ClassSessionGuestSummary[], InfrastructureError>>;
  /**
   * Adds one guest to a session if a seat is free. The seat check and the
   * insert run in one transaction with the session row locked, so two people
   * can never take the last seat. Returns the guest's new booking reference.
   * The custom field answers are saved on the guest's seat.
   */
  addGuestIfSeatAvailable(
    sessionId: string,
    customerId: string,
    addedBy: string,
    customFieldAnswers?: CustomFieldAnswer[],
    termsAcceptedAt?: Date | null,
  ): Promise<
    Result<
      { bookingRef: string },
      | ClassSessionNotFoundError
      | ClassSessionFullError
      | AlreadyJoinedClassSessionError
      | InfrastructureError
    >
  >;
  /**
   * True when the team member already has a booking or runs another class
   * session overlapping [startTime, endTime), both ISO 8601 UTC. Pass
   * `excludeSessionId` when editing, so a session doesn't conflict with itself.
   */
  hasProviderConflict(
    businessId: string,
    userId: string,
    startTime: string,
    endTime: string,
    excludeSessionId?: string,
  ): Promise<Result<boolean, InfrastructureError>>;
  /** Of the given customer ids, the ones that exist (not deleted) in the business. */
  findExistingCustomerIds(
    customerIds: string[],
    businessId: string,
  ): Promise<Result<string[], InfrastructureError>>;
}

export const IClassSessionRepository = Symbol('IClassSessionRepository');
