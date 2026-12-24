import { err, ok } from '../shared';
import type { Result, ValidationError } from '../shared';
import {
  addAmounts,
  compareAmounts,
  isValidAmount,
  normalizeAmount,
  subtractAmounts,
} from '../shared';
import type { ProviderPaymentState } from '../payment-providers/provider.messages';
import type {
  PaymentCurrency,
  PaymentProviderName,
  PaymentStatus,
} from '../payment-providers/types';
import type { PaymentKind } from '../payment-settings/types';
import type { BookingPaymentStatus } from './types';

// ── Props ─────────────────────────────────────────────────────────────────────

/**
 * What the payment is for: a booking of a service, or a guest's seat in a
 * class session. Exactly one is set.
 */
export type PaymentTarget =
  | { kind: 'booking'; bookingId: string }
  | { kind: 'class_seat'; classSessionId: string; customerId: string };

/**
 * Who paid, as typed on the booking page: for the receipt and for the emails
 * sent once the payment goes through.
 */
export interface PaymentContact {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string | null;
  readonly phone: string | null;
}

export interface PaymentTransactionProps {
  readonly id: string;
  readonly businessId: string;
  readonly providerId: string;
  readonly target: PaymentTarget;
  /** The booking's human-readable reference, kept after the booking is deleted. */
  readonly bookingRef: string;
  readonly contact: PaymentContact;
  readonly providerName: PaymentProviderName;
  /** Null until the provider has accepted the payment. */
  readonly providerPaymentId: string | null;
  /** Sent with every create call, so a retry never charges twice. */
  readonly idempotenceKey: string;

  readonly amount: string; // decimal string, e.g. "1500.00"
  readonly currency: PaymentCurrency;
  readonly kind: PaymentKind;
  readonly capture: boolean; // false = two-step, the business captures later
  /**
   * Payment is required: the booking holds its slot only until the payment
   * succeeds or the hold runs out, and is cancelled if it doesn't.
   */
  readonly holdsSlot: boolean;
  readonly status: PaymentStatus;
  readonly cancellationReason: string | null; // the provider's reason, e.g. "expired_on_confirmation"
  readonly paymentMethod: string | null; // e.g. "bank_card", "sbp"
  readonly paymentMethodTitle: string | null; // e.g. "Bank card *4477"
  readonly commission: string | null; // the provider's fee, once known
  readonly testMode: boolean;

  /** When the customer must have paid by; the slot is freed after. */
  readonly holdExpiresAt: Date;
  /** For `waiting_for_capture`: the provider's capture deadline. */
  readonly captureExpiresAt: Date | null;
  readonly paidAt: Date | null;
  readonly refundedAmount: string;

  // audit — createdBy is the customer id for booking page payments
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

export interface CreatePaymentTransactionInput {
  id: string;
  businessId: string;
  providerId: string;
  target: PaymentTarget;
  bookingRef: string;
  contact: PaymentContact;
  providerName: PaymentProviderName;
  amount: string;
  currency: PaymentCurrency;
  kind: PaymentKind;
  capture: boolean;
  holdsSlot: boolean;
  testMode: boolean;
  holdExpiresAt: Date;
  createdBy: string;
}

const invalid = (message: string): ValidationError => ({
  kind: 'validation',
  message,
  timestamp: new Date(),
});

/**
 * Status only moves forward. `succeeded` and `canceled` are final; a payment
 * can't be cancelled once it has succeeded (a refund is used instead).
 */
const ALLOWED_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  pending: ['waiting_for_capture', 'succeeded', 'canceled'],
  waiting_for_capture: ['succeeded', 'canceled'],
  succeeded: [],
  canceled: [],
};

// ── Entity ────────────────────────────────────────────────────────────────────

export class PaymentTransaction {
  private readonly props: PaymentTransactionProps;

  private constructor(props: PaymentTransactionProps) {
    this.props = props;
  }

  static create(input: CreatePaymentTransactionInput): Result<PaymentTransaction, ValidationError> {
    if (!isValidAmount(input.amount)) return err(invalid('The amount must be a decimal string'));
    const amount = normalizeAmount(input.amount);
    if (compareAmounts(amount, '0.00') <= 0)
      return err(invalid('The amount to pay must be more than zero'));

    const now = new Date();
    return ok(
      new PaymentTransaction({
        id: input.id,
        businessId: input.businessId,
        providerId: input.providerId,
        target: input.target,
        bookingRef: input.bookingRef,
        contact: input.contact,
        providerName: input.providerName,
        providerPaymentId: null,
        // one key per payment row: a retry of the same create reuses it
        idempotenceKey: input.id,
        amount,
        currency: input.currency,
        kind: input.kind,
        capture: input.capture,
        holdsSlot: input.holdsSlot,
        status: 'pending',
        cancellationReason: null,
        paymentMethod: null,
        paymentMethodTitle: null,
        commission: null,
        testMode: input.testMode,
        holdExpiresAt: input.holdExpiresAt,
        captureExpiresAt: null,
        paidAt: null,
        refundedAmount: '0.00',
        createdAt: now,
        createdBy: input.createdBy,
        updatedAt: now,
        updatedBy: input.createdBy,
        deletedAt: null,
        deletedBy: null,
        isDeleted: false,
      }),
    );
  }

  /**
   * Reconstitutes a Payment from already-validated data (e.g. a database row).
   * Never call with raw untrusted input.
   */
  static reconstitute(props: PaymentTransactionProps): PaymentTransaction {
    return new PaymentTransaction(props);
  }

  // ── Business rules ──────────────────────────────────────────────────────────

  static canMoveTo(from: PaymentStatus, to: PaymentStatus): boolean {
    return from === to || ALLOWED_TRANSITIONS[from].includes(to);
  }

  get isFinal(): boolean {
    return this.props.status === 'succeeded' || this.props.status === 'canceled';
  }

  get isPaid(): boolean {
    return this.props.status === 'succeeded' || this.props.status === 'waiting_for_capture';
  }

  /** Whether the slot hold has run out without the customer paying. */
  isHoldExpired(now: Date = new Date()): boolean {
    return this.props.status === 'pending' && this.props.holdExpiresAt.getTime() <= now.getTime();
  }

  /** How much can still be refunded. */
  get refundableAmount(): string {
    if (this.props.status !== 'succeeded') return '0.00';
    if (compareAmounts(this.props.amount, this.props.refundedAmount) <= 0) return '0.00';
    return subtractAmounts(this.props.amount, this.props.refundedAmount);
  }

  /** The status shown on the booking. */
  get bookingPaymentStatus(): BookingPaymentStatus {
    switch (this.props.status) {
      case 'pending':
        return 'pending';
      case 'waiting_for_capture':
        return 'authorized';
      case 'canceled':
        return 'failed';
      case 'succeeded': {
        const refunded = compareAmounts(this.props.refundedAmount, '0.00');
        if (refunded === 0) return 'paid';
        return compareAmounts(this.props.refundedAmount, this.props.amount) >= 0
          ? 'refunded'
          : 'partially_refunded';
      }
    }
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  /** Records the provider's id once it has accepted the payment. */
  attachProviderPayment(providerPaymentId: string, updatedBy: string): PaymentTransaction {
    if (this.props.providerPaymentId === providerPaymentId) return this;
    return new PaymentTransaction({
      ...this.props,
      providerPaymentId,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /**
   * Applies the provider's view of the payment. Status only moves forward:
   * an older or repeated state is ignored, so webhooks can arrive late,
   * twice or out of order. Fails if the provider reports a different amount.
   */
  applyProviderState(
    state: ProviderPaymentState,
    updatedBy: string,
  ): Result<PaymentTransaction, ValidationError> {
    if (compareAmounts(normalizeAmount(state.amount), this.props.amount) !== 0)
      return err(invalid('The provider reports a different amount for this payment'));

    const statusMoves =
      state.status !== this.props.status &&
      PaymentTransaction.canMoveTo(this.props.status, state.status);
    const status = statusMoves ? state.status : this.props.status;

    // details only ever fill in or grow, never go back
    const refundedAmount =
      compareAmounts(state.refundedAmount, this.props.refundedAmount) > 0
        ? normalizeAmount(state.refundedAmount)
        : this.props.refundedAmount;

    const next: PaymentTransactionProps = {
      ...this.props,
      status,
      cancellationReason:
        status === 'canceled'
          ? (state.cancellationReason ?? this.props.cancellationReason)
          : this.props.cancellationReason,
      paymentMethod: state.paymentMethod ?? this.props.paymentMethod,
      paymentMethodTitle: state.paymentMethodTitle ?? this.props.paymentMethodTitle,
      commission: state.commission ?? this.props.commission,
      captureExpiresAt:
        status === 'waiting_for_capture'
          ? (state.captureExpiresAt ?? this.props.captureExpiresAt)
          : this.props.captureExpiresAt,
      paidAt:
        status === 'succeeded' && !this.props.paidAt
          ? (state.capturedAt ?? new Date())
          : this.props.paidAt,
      refundedAmount,
      testMode: state.testMode,
    };

    if (PaymentTransaction.sameState(this.props, next)) return ok(this);
    return ok(new PaymentTransaction({ ...next, updatedAt: new Date(), updatedBy }));
  }

  /** Marks the payment cancelled on our side, e.g. when the hold expired. */
  cancel(reason: string, updatedBy: string): Result<PaymentTransaction, ValidationError> {
    if (this.props.status === 'canceled') return ok(this);
    if (!PaymentTransaction.canMoveTo(this.props.status, 'canceled'))
      return err(invalid('A succeeded payment can’t be cancelled; refund it instead'));
    return ok(
      new PaymentTransaction({
        ...this.props,
        status: 'canceled',
        cancellationReason: reason,
        updatedAt: new Date(),
        updatedBy,
      }),
    );
  }

  /** Checks a refund of `amount` is allowed. */
  validateRefund(amount: string): ValidationError | null {
    if (this.props.status !== 'succeeded')
      return invalid('Only a succeeded payment can be refunded');
    if (!isValidAmount(amount)) return invalid('The refund amount must be a decimal string');
    if (compareAmounts(amount, '0.00') <= 0) return invalid('The refund must be more than zero');
    if (compareAmounts(amount, this.refundableAmount) > 0)
      return invalid(`At most ${this.refundableAmount} can be refunded`);
    return null;
  }

  /** Adds a succeeded refund to the refunded total, never past the amount paid. */
  recordRefund(amount: string, updatedBy: string): Result<PaymentTransaction, ValidationError> {
    const problem = this.validateRefund(amount);
    if (problem) return err(problem);
    return ok(
      new PaymentTransaction({
        ...this.props,
        refundedAmount: addAmounts(this.props.refundedAmount, amount),
        updatedAt: new Date(),
        updatedBy,
      }),
    );
  }

  private static sameState(a: PaymentTransactionProps, b: PaymentTransactionProps): boolean {
    return (
      a.status === b.status &&
      a.cancellationReason === b.cancellationReason &&
      a.paymentMethod === b.paymentMethod &&
      a.paymentMethodTitle === b.paymentMethodTitle &&
      a.commission === b.commission &&
      a.captureExpiresAt?.getTime() === b.captureExpiresAt?.getTime() &&
      a.paidAt?.getTime() === b.paidAt?.getTime() &&
      a.refundedAmount === b.refundedAmount &&
      a.testMode === b.testMode
    );
  }

  // ── Identity ────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: PaymentTransaction): boolean {
    return this.props.id === other.props.id;
  }

  toProps(): PaymentTransactionProps {
    return this.props;
  }

  // ── Fields ──────────────────────────────────────────────────────────────────

  get businessId(): string {
    return this.props.businessId;
  }
  get providerId(): string {
    return this.props.providerId;
  }
  get target(): PaymentTarget {
    return this.props.target;
  }
  get bookingRef(): string {
    return this.props.bookingRef;
  }
  get contact(): PaymentContact {
    return this.props.contact;
  }
  get providerName(): PaymentProviderName {
    return this.props.providerName;
  }
  get providerPaymentId(): string | null {
    return this.props.providerPaymentId;
  }
  get idempotenceKey(): string {
    return this.props.idempotenceKey;
  }
  get amount(): string {
    return this.props.amount;
  }
  get currency(): PaymentCurrency {
    return this.props.currency;
  }
  get kind(): PaymentKind {
    return this.props.kind;
  }
  get capture(): boolean {
    return this.props.capture;
  }
  get holdsSlot(): boolean {
    return this.props.holdsSlot;
  }
  get status(): PaymentStatus {
    return this.props.status;
  }
  get cancellationReason(): string | null {
    return this.props.cancellationReason;
  }
  get paymentMethod(): string | null {
    return this.props.paymentMethod;
  }
  get paymentMethodTitle(): string | null {
    return this.props.paymentMethodTitle;
  }
  get commission(): string | null {
    return this.props.commission;
  }
  get testMode(): boolean {
    return this.props.testMode;
  }
  get holdExpiresAt(): Date {
    return this.props.holdExpiresAt;
  }
  get captureExpiresAt(): Date | null {
    return this.props.captureExpiresAt;
  }
  get paidAt(): Date | null {
    return this.props.paidAt;
  }
  get refundedAmount(): string {
    return this.props.refundedAmount;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get deletedBy(): string | null {
    return this.props.deletedBy;
  }
  get isDeleted(): boolean {
    return this.props.isDeleted;
  }
}
