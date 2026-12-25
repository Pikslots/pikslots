import type { Result } from '../../shared';
import type { Booking } from '../../booking/booking.entity';
import type { CustomerManageBookingError } from '../errors';

export interface CustomerRescheduleBookingCommand {
  token: string;
  code: string;
  bookingStartTime: string; // ISO 8601 UTC. The end follows from the booking's duration.
}

export interface CustomerRescheduleBookingResult {
  booking: Booking;
  token: string; // The new "Manage booking" link token: the old one stops working once the time changes.
}

export const ICustomerRescheduleBookingUseCase = Symbol('ICustomerRescheduleBookingUseCase');

export interface CustomerRescheduleBookingUseCase {
  execute(
    command: CustomerRescheduleBookingCommand,
  ): Promise<Result<CustomerRescheduleBookingResult, CustomerManageBookingError>>;
}
