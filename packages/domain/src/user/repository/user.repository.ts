import type { Result } from '../../shared/result';
import type {
  BookingTimePolicies,
  InfrastructureError,
  Slot,
  UserBreak,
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
  findByUsername(
    username: string,
  ): Promise<Result<User | null, UserNotFoundError | InfrastructureError>>;
  findAllByRole(role: UserRole, businessId?: string): Promise<Result<User[], InfrastructureError>>; // businessId limits the list to one business
  update(user: User): Promise<Result<void, UserNotFoundError | InfrastructureError>>;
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
  findUserTimeoffsByDate(
    userId: string,
    businessId: string,
    startDate: string,
  ): Promise<
    Result<
      {
        title: string;
        startDateTime: string;
        endDateTime: string;
        allDay: boolean;
        timeZone: string;
      }[],
      InfrastructureError
    >
  >;
  findUserTimeoffsWithinShedulingWindow(
    userId: string,
    businessId: string,
    windowStartDate: string,
    windowEndDate: string,
  ): Promise<
    Result<
      {
        title: string;
        startDateTime: string;
        endDateTime: string;
        allDay: boolean;
        timeZone: string;
      }[],
      InfrastructureError
    >
  >;
}

export const IUserRepository = Symbol('IUserRepository');
