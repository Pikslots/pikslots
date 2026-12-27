import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { BookingConflictError } from '../errors';
import type { Booking, ServiceSnapshot } from '../booking.entity';

export interface RegisterBookingCommand {
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceId: string;
  userId: string;
  serviceSnapshot: ServiceSnapshot;
  customerId: string;
  createdBy: string;
  label?: string | null;
  notes?: string | null;
}

export const IRegisterBookingUseCase = Symbol('IRegisterBookingUseCase');

export interface RegisterBookingUseCase {
  execute(
    command: RegisterBookingCommand,
  ): Promise<Result<Booking, BookingConflictError | UnauthorizedError | InfrastructureError>>;
}
