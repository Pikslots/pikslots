import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { BookingNotFoundError, BookingConflictError } from '../errors';
import type { Booking } from '../booking.entity';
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
  label?: string | null;
  notes?: string | null;
  /** False skips the customer's change email. Defaults to true. */
  notifyCustomer?: boolean;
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
      | ServiceNotFoundError
      | CustomerNotFoundError
      | UserNotFoundError
      | UnauthorizedError
      | InfrastructureError
    >
  >;
}
