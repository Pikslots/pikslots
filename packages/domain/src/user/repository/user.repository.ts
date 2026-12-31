import type { Result } from '../../shared/result';
import type {
  BookingTimePolicies,
  InfrastructureError,
  Slot,
  UserBreak,
  UserTimeoff,
  WeekDay,
} from '../../shared';
import type { UserAlreadyExistsError, UserNotFoundError } from '../errors';
import type { User } from '../user.entity';
import type { UserRole } from '../types';

export interface UserRepository {
  save(user: User): Promise<Result<void, UserAlreadyExistsError | InfrastructureError>>;
  findById(id: string): Promise<Result<User | null, UserNotFoundError | InfrastructureError>>;
  findByEmail(email: string): Promise<Result<User | null, UserNotFoundError | InfrastructureError>>;
  findAllByBusiness(businessId: string): Promise<Result<User[], InfrastructureError>>;
  // includes soft-deleted users so historical records (e.g. audit logs) can still resolve them
  findAllByIds(ids: string[]): Promise<Result<User[], InfrastructureError>>;
  findAllByRole(role: UserRole, businessId?: string): Promise<Result<User[], InfrastructureError>>; // businessId limits the list to one business
  update(user: User): Promise<Result<void, UserNotFoundError | InfrastructureError>>;
  updateProfile(
    user: User,
  ): Promise<Result<void, UserNotFoundError | UserAlreadyExistsError | InfrastructureError>>; // `update` for a write that may change the email: UserAlreadyExistsError when another user has it
  existsByEmail(email: string): Promise<Result<boolean, InfrastructureError>>;
  existsByUsername(username: string): Promise<Result<boolean, InfrastructureError>>;
  /** Times the team member is booked, overlapping [startDateTime, endDateTime). */
  findBookedSlotsForUser(
    userId: string,
    businessId: string,
    startDateTime: string,
    endDateTime: string,
  ): Promise<Result<Slot[], InfrastructureError>>;
  /** Times the team member runs a class session, overlapping [startDateTime, endDateTime). */
  findClassSessionSlotsForUser(
    userId: string,
    businessId: string,
    startDateTime: string,
    endDateTime: string,
  ): Promise<Result<Slot[], InfrastructureError>>;
  /** The team member's breaks on one weekday, or on every weekday without `day`. */
  findUserBreaks(
    userId: string,
    busniessId: string,
    day?: WeekDay,
  ): Promise<Result<UserBreak[], InfrastructureError>>;
  findBookingTimePolicies(
    businessId: string,
  ): Promise<Result<BookingTimePolicies, InfrastructureError>>;
  /**
   * Time off that may fall inside [rangeStart, rangeEnd). Repeating time off that
   * began earlier is included, so expand each one before using its times.
   */
  findUserTimeoffsForRange(
    userId: string,
    businessId: string,
    rangeStart: string,
    rangeEnd: string,
  ): Promise<Result<UserTimeoff[], InfrastructureError>>;
}

export const IUserRepository = Symbol('IUserRepository');
