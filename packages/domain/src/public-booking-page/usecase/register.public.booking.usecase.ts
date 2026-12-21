import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { BookingConflictError } from '../../booking/errors';
import type { Booking } from '../../booking/booking.entity';
import type { CustomerAlreadyExistsError, CustomerNotFoundError } from '../../customer';
import type { ServiceNotFoundError } from '../../service';
import type { OnlineBookingDisabledError, OutsideSchedulingWindowError } from '../errors';
import type { InvalidCustomFieldAnswerError } from '../../business/errors';

/** Contact details collected from the public booking flow. */
export interface PublicBookingContactInput {
  firstName: string;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  /**
   * Answers to the business's custom contact fields, keyed by label. Checkbox
   * and switch answers are `"true"` or `"false"`.
   */
  customFields?: Record<string, string>;
}

export interface RegisterPublicBookingCommand {
  bookingDate: string;
  bookingStartTime: string;
  bookingEndTime: string;
  businessId: string;
  serviceId: string;
  /** Assigned team member. */
  userId: string;
  contact: PublicBookingContactInput;
  termsAccepted?: boolean;
}

export type RegisterPublicBookingError =
  | OnlineBookingDisabledError
  | OutsideSchedulingWindowError
  | InvalidCustomFieldAnswerError
  | BookingConflictError
  | ServiceNotFoundError
  | CustomerAlreadyExistsError
  | CustomerNotFoundError
  | UnauthorizedError
  | InfrastructureError;

export const IRegisterPublicBookingUseCase = Symbol('IRegisterPublicBookingUseCase');

export interface RegisterPublicBookingUseCase {
  execute(
    command: RegisterPublicBookingCommand,
  ): Promise<Result<Booking, RegisterPublicBookingError>>;
}
