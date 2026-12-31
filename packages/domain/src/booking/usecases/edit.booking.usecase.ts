import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type {
  BookingNotFoundError,
  BookingConflictError,
  TeamMemberUnavailableError,
  BookingStatusNotAllowedError,
} from '../errors';
import type { Booking, BookingStatus } from '../booking.entity';
import type { ServiceNotFoundError } from '../../service';
import type { CustomerNotFoundError } from '../../customer';
import type { UserNotFoundError } from '../../user';

export interface EditBookingUseCaseCommand {
  bookingId: string;
  bookingStartTime: string /** ISO 8601 UTC datetime string */;
  bookingEndTime: string /** ISO 8601 UTC datetime string */;
  serviceId: string;
  customerId: string;
  userId: string;
  updatedBy: string;
  status?: BookingStatus; // left out, the status is kept
  notes?: string | null;
  /** False skips the customer's change email. Defaults to true. */
  notifyCustomer?: boolean;
  ignoreAvailability?: boolean; // true moves the booking even outside the team member's working hours, or into their break or time off
  /** Price for this booking in minor units. Left out, the current (or new service's) price is kept. */
  cost?: number;
  /** Duration for this booking in minutes. Left out, the current (or new service's) duration is kept. */
  durationInMins?: number;
}

export const IEditBookingUseCase = Symbol('IEditBookingUseCase');

export interface EditBookingUseCase {
  execute(
    command: EditBookingUseCaseCommand,
  ): Promise<
    Result<
      Booking,
      | BookingNotFoundError
      | BookingConflictError
      | TeamMemberUnavailableError
      | BookingStatusNotAllowedError
      | ServiceNotFoundError
      | CustomerNotFoundError
      | UserNotFoundError
      | UnauthorizedError
      | InfrastructureError
    >
  >;
}
