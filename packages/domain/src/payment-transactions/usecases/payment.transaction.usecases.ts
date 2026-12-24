import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type {
  PaymentProviderAuthError,
  PaymentProviderNotFoundError,
  PaymentProviderRejectedError,
} from '../../payment-providers/errors';
import type { PaymentStatus, PaymentWebhookEvent } from '../../payment-providers/types';
import type { OnlinePaymentsUnavailableError } from '../../payment-settings/errors';
import type { PaymentTransactionNotFoundError, PaymentTransactionStateError } from '../errors';
import type {
  PaymentContact,
  PaymentTarget,
  PaymentTransaction,
} from '../payment.transaction.entity';
import type { PaymentRefund } from '../payment.refund.entity';
import type { PaymentTransactionsPage } from '../repository';

type ProviderFailure = PaymentProviderAuthError | PaymentProviderRejectedError;

// ── Booking page ──────────────────────────────────────────────────────────────

/** A payment ready for the checkout widget. The token is shown once and never stored. */
export interface CheckoutPayment {
  transaction: PaymentTransaction;
  confirmationToken: string;
}

export interface StartBookingPaymentCommand {
  businessId: string;
  target: PaymentTarget;
  bookingRef: string;
  /**
   * The booking's price in minor units (kopecks), from the service snapshot's or
   * the class session's `cost`. Never from the client.
   */
  priceInMinorUnits: number;
  /** Shown in YooKassa and on the receipt, e.g. the service title. */
  description: string;
  /** As typed on the booking page. Email or phone is required when receipts are on. */
  contact: PaymentContact;
  /** True when payment is required: the slot is freed if the payment fails. */
  holdsSlot: boolean;
  createdBy: string;
}

export const IStartBookingPaymentUseCase = Symbol('IStartBookingPaymentUseCase');

/**
 * Creates a payment for a booking made on the booking page. Null when there
 * is nothing to charge (online payments are off, or the price is zero).
 */
export interface StartBookingPaymentUseCase {
  execute(
    command: StartBookingPaymentCommand,
  ): Promise<
    Result<
      CheckoutPayment | null,
      OnlinePaymentsUnavailableError | ValidationError | ProviderFailure | InfrastructureError
    >
  >;
}

export const IRetryBookingPaymentUseCase = Symbol('IRetryBookingPaymentUseCase');

/**
 * The widget's token expired: makes a new payment on the same booking, with a
 * new idempotence key. Fails if the booking is already paid or was released.
 */
export interface RetryBookingPaymentUseCase {
  execute(command: {
    transactionId: string;
  }): Promise<
    Result<
      CheckoutPayment,
      | PaymentTransactionNotFoundError
      | PaymentTransactionStateError
      | OnlinePaymentsUnavailableError
      | ValidationError
      | ProviderFailure
      | InfrastructureError
    >
  >;
}

export const IGetPublicPaymentStatusUseCase = Symbol('IGetPublicPaymentStatusUseCase');

/**
 * What the booking page polls after the widget says the customer paid. The
 * status comes from the provider, never from the widget.
 */
export interface GetPublicPaymentStatusUseCase {
  execute(command: {
    transactionId: string;
  }): Promise<Result<PaymentTransaction, PaymentTransactionNotFoundError | InfrastructureError>>;
}

// ── Sync with the provider ────────────────────────────────────────────────────

export const ISyncPaymentUseCase = Symbol('ISyncPaymentUseCase');

/**
 * Re-fetches a payment from the provider and applies what it says: marks the
 * booking paid, releases the slot, sends the notifications. Used by webhooks,
 * the hold expiry job, reconciliation and the booking page's polling. Safe to
 * run any number of times.
 */
export interface SyncPaymentUseCase {
  execute(command: {
    transactionId: string;
  }): Promise<
    Result<
      PaymentTransaction,
      PaymentTransactionNotFoundError | ProviderFailure | InfrastructureError
    >
  >;
}

export interface HandlePaymentWebhookCommand {
  providerId: string;
  event: PaymentWebhookEvent;
  /** The provider's payment or refund id. The rest of the body is never trusted. */
  objectId: string;
}

export const IHandlePaymentWebhookUseCase = Symbol('IHandlePaymentWebhookUseCase');

export interface HandlePaymentWebhookUseCase {
  execute(
    command: HandlePaymentWebhookCommand,
  ): Promise<Result<void, PaymentProviderNotFoundError | ProviderFailure | InfrastructureError>>;
}

export const IExpirePaymentHoldUseCase = Symbol('IExpirePaymentHoldUseCase');

/**
 * The hold ran out: re-fetches the payment, and if it still isn't paid,
 * cancels it (when the provider allows) and releases the slot.
 */
export interface ExpirePaymentHoldUseCase {
  execute(command: {
    transactionId: string;
  }): Promise<Result<PaymentTransaction, PaymentTransactionNotFoundError | InfrastructureError>>;
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export interface PaymentTransactionWithRefunds {
  transaction: PaymentTransaction;
  refunds: PaymentRefund[];
}

export interface FindBusinessPaymentTransactionsCommand {
  businessId: string;
  status?: PaymentStatus;
  from?: string;
  to?: string;
  cursor?: string | null;
  limit?: number;
}

export interface BusinessPaymentTransactionsResult extends Omit<
  PaymentTransactionsPage,
  'transactions'
> {
  transactions: PaymentTransactionWithRefunds[];
}

export const IFindBusinessPaymentTransactionsUseCase = Symbol(
  'IFindBusinessPaymentTransactionsUseCase',
);

export interface FindBusinessPaymentTransactionsUseCase {
  execute(
    command: FindBusinessPaymentTransactionsCommand,
  ): Promise<Result<BusinessPaymentTransactionsResult, UnauthorizedError | InfrastructureError>>;
}

export const IFindTargetPaymentTransactionUseCase = Symbol('IFindTargetPaymentTransactionUseCase');

/** The newest payment of a booking or class seat, for the booking view. */
export interface FindTargetPaymentTransactionUseCase {
  execute(command: {
    businessId: string;
    target: PaymentTarget;
  }): Promise<
    Result<PaymentTransactionWithRefunds | null, UnauthorizedError | InfrastructureError>
  >;
}

type ManageError =
  | PaymentTransactionNotFoundError
  | PaymentTransactionStateError
  | PaymentProviderNotFoundError
  | ProviderFailure
  | UnauthorizedError
  | InfrastructureError;

export const ICapturePaymentUseCase = Symbol('ICapturePaymentUseCase');

export interface CapturePaymentUseCase {
  execute(command: { transactionId: string }): Promise<Result<PaymentTransaction, ManageError>>;
}

export const ICancelPaymentUseCase = Symbol('ICancelPaymentUseCase');

/** Cancels a payment waiting for capture: the held money goes back to the customer. */
export interface CancelPaymentUseCase {
  execute(command: { transactionId: string }): Promise<Result<PaymentTransaction, ManageError>>;
}

export interface RefundPaymentCommand {
  transactionId: string;
  /** Leave out to refund everything that's left. */
  amount?: string;
  reason: string;
}

export const IRefundPaymentUseCase = Symbol('IRefundPaymentUseCase');

export interface RefundPaymentUseCase {
  execute(
    command: RefundPaymentCommand,
  ): Promise<Result<PaymentTransactionWithRefunds, ManageError | ValidationError>>;
}
