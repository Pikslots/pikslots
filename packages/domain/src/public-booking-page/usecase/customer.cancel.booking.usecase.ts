import type { Result } from '../../shared';
import type { Booking } from '../../booking/booking.entity';
import type { CustomerManageBookingError } from '../errors';

export interface CustomerCancelBookingCommand {
  token: string;
  code: string;
}

export const ICustomerCancelBookingUseCase = Symbol('ICustomerCancelBookingUseCase');

export interface CustomerCancelBookingUseCase {
  execute(
    command: CustomerCancelBookingCommand,
  ): Promise<Result<Booking, CustomerManageBookingError>>;
}
