import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type {
  BookingConflictError,
  BookingStatusNotAllowedError,
  TeamMemberUnavailableError,
} from '../errors';
import type { Booking, BookingStatus } from '../booking.entity';
import type { CustomerNotFoundError } from '../../customer';
import type { ServiceNotFoundError } from '../../service';
import type { UserNotFoundError } from '../../user';

export interface RegisterBookingCommand {
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceId: string;
  userId: string;
  cost?: number; // price for this booking in minor units; left out, the service's price. Title, color and duration never come from the caller
  customerId: string;
  createdBy: string;
  status?: BookingStatus; // defaults to 'confirmed', which is confirmed to the customer
  notes?: string | null;
  ignoreAvailability?: boolean; // true books the time even outside the team member's working hours, or during their break or time off
}

export const IRegisterBookingUseCase = Symbol('IRegisterBookingUseCase');

export interface RegisterBookingUseCase {
  execute(
    command: RegisterBookingCommand,
  ): Promise<
    Result<
      Booking,
      | BookingConflictError
      | TeamMemberUnavailableError
      | BookingStatusNotAllowedError
      | CustomerNotFoundError
      | ServiceNotFoundError
      | UserNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  >;
}
