import type {
  CheckoutPayment,
  InfrastructureError,
  PaymentContact,
  PaymentTarget,
  PublicBookingPaymentError,
  Result,
  ValidationError,
} from '@pikslots/domain';

export interface BookingPaymentPlan {
  /** Take a payment for this booking. */
  pay: boolean;
  /**
   * The payment is required: the booking waits for it, holds its slot until
   * the hold runs out, and its confirmations go out once it is paid.
   */
  required: boolean;
}

/**
 * How the public booking page takes a payment with a booking: plan before
 * anything is written, then start the payment once it is. Kept apart from
 * its implementation so the booking module needs no database code to use it.
 */
export interface BookingPayments {
  plan(input: {
    businessId: string;
    payNow?: boolean;
    contact: { email?: string | null; phone?: string | null };
  }): Promise<
    Result<BookingPaymentPlan, ValidationError | InfrastructureError>
  >;

  /** Call right after the booking or seat is saved, while the slot is held. */
  markAwaitingPayment(
    target: PaymentTarget,
  ): Promise<Result<void, InfrastructureError>>;

  start(input: {
    plan: BookingPaymentPlan;
    businessId: string;
    target: PaymentTarget;
    bookingRef: string;
    priceInMinorUnits: number;
    description: string;
    contact: PaymentContact;
    createdBy: string;
  }): Promise<
    Result<
      CheckoutPayment | null,
      PublicBookingPaymentError | InfrastructureError
    >
  >;
}

export const IBookingPayments = Symbol('IBookingPayments');
