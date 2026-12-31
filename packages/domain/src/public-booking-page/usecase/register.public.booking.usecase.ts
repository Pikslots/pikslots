import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type {
  PaymentProviderAuthError,
  PaymentProviderRejectedError,
} from '../../payment-providers/errors';
import type { OnlinePaymentsUnavailableError } from '../../payment-settings/errors';
import type { CheckoutPayment } from '../../payment-transactions/usecases';
import type { BookingConflictError } from '../../booking/errors';
import type { Booking } from '../../booking/booking.entity';
import type { CustomerAlreadyExistsError, CustomerNotFoundError } from '../../customer';
import type { ServiceNotFoundError } from '../../service';
import type {
  OnlineBookingDisabledError,
  OutsideBookingWindowError,
  TermsNotAcceptedError,
} from '../errors';
import type {
  InvalidCustomFieldAnswerError,
  MissingRequiredContactFieldError,
} from '../../business/errors';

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
  bookingStartTime: string; // ISO 8601 UTC. The end follows from the service's duration.
  businessId: string;
  serviceId: string;
  /** Assigned team member. */
  userId: string;
  contact: PublicBookingContactInput;
  termsAccepted?: boolean;
  /** When payment is optional: whether the customer chose to pay now. */
  payNow?: boolean;
}

/** Why a booking that takes an online payment couldn't be made. */
export type PublicBookingPaymentError =
  | ValidationError
  | OnlinePaymentsUnavailableError
  | PaymentProviderAuthError
  | PaymentProviderRejectedError;

export interface RegisterPublicBookingResult {
  booking: Booking;
  /** Set when the booking takes an online payment: the booking page shows the checkout widget. */
  payment: CheckoutPayment | null;
}

export type RegisterPublicBookingError =
  | OnlineBookingDisabledError
  | OutsideBookingWindowError
  | MissingRequiredContactFieldError
  | InvalidCustomFieldAnswerError
  | TermsNotAcceptedError
  | BookingConflictError
  | ServiceNotFoundError
  | CustomerAlreadyExistsError
  | CustomerNotFoundError
  | UnauthorizedError
  | PublicBookingPaymentError
  | InfrastructureError;

export const IRegisterPublicBookingUseCase = Symbol('IRegisterPublicBookingUseCase');

export interface RegisterPublicBookingUseCase {
  execute(
    command: RegisterPublicBookingCommand,
  ): Promise<Result<RegisterPublicBookingResult, RegisterPublicBookingError>>;
}
