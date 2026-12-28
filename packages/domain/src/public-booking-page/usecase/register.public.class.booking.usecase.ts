import type { InfrastructureError, Result } from '../../shared';
import type {
  AlreadyJoinedClassSessionError,
  ClassSession,
  ClassSessionFullError,
  ClassSessionNotFoundError,
} from '../../class-session';
import type { CustomerAlreadyExistsError, CustomerNotFoundError } from '../../customer';
import type { OnlineBookingDisabledError, TermsNotAcceptedError } from '../errors';
import type {
  InvalidCustomFieldAnswerError,
  MissingRequiredContactFieldError,
} from '../../business/errors';
import type {
  PublicBookingContactInput,
  PublicBookingPaymentError,
} from './register.public.booking.usecase';
import type { CheckoutPayment } from '../../payment-transactions/usecases';

export interface RegisterPublicClassBookingCommand {
  businessId: string;
  classSessionId: string;
  contact: PublicBookingContactInput;
  termsAccepted?: boolean;
  /** When payment is optional: whether the customer chose to pay now. */
  payNow?: boolean;
}

export type RegisterPublicClassBookingError =
  | OnlineBookingDisabledError
  | MissingRequiredContactFieldError
  | InvalidCustomFieldAnswerError
  | TermsNotAcceptedError
  | ClassSessionNotFoundError
  | ClassSessionFullError
  | AlreadyJoinedClassSessionError
  | CustomerAlreadyExistsError
  | CustomerNotFoundError
  | PublicBookingPaymentError
  | InfrastructureError;

export interface RegisterPublicClassBookingResult {
  /** The guest's own booking reference, e.g. "BK3KX9M2P". */
  bookingRef: string;
  session: ClassSession;
  /** Set when the seat takes an online payment: the booking page shows the checkout widget. */
  payment: CheckoutPayment | null;
}

export const IRegisterPublicClassBookingUseCase = Symbol('IRegisterPublicClassBookingUseCase');

/** Books one seat in a scheduled class session for a guest from the public booking page. */
export interface RegisterPublicClassBookingUseCase {
  execute(
    command: RegisterPublicClassBookingCommand,
  ): Promise<Result<RegisterPublicClassBookingResult, RegisterPublicClassBookingError>>;
}
