import { err, ok } from '../shared';
import type { Result, ValidationError } from '../shared';
import { compareAmounts, isValidAmount, normalizeAmount } from '../shared';
import type { PaymentCurrency, RefundStatus } from '../payment-providers/types';

export const REFUND_LIMITS = { reasonMaxLength: 250 } as const;

export interface PaymentRefundProps {
  readonly id: string;
  readonly transactionId: string;
  readonly businessId: string;
  readonly providerRefundId: string | null;
  /** Sent with the create call, so a retry never refunds twice. */
  readonly idempotenceKey: string;
  readonly amount: string;
  readonly currency: PaymentCurrency;
  readonly status: RefundStatus;
  readonly reason: string;
  readonly createdAt: Date;
  readonly createdBy: string; // user id
  readonly updatedAt: Date;
  readonly updatedBy: string;
}

export interface CreatePaymentRefundInput {
  id: string;
  transactionId: string;
  businessId: string;
  amount: string;
  currency: PaymentCurrency;
  reason: string;
  createdBy: string;
}

const invalid = (message: string): ValidationError => ({
  kind: 'validation',
  message,
  timestamp: new Date(),
});

const ALLOWED: Record<RefundStatus, readonly RefundStatus[]> = {
  pending: ['succeeded', 'canceled'],
  succeeded: [],
  canceled: [],
};

export class PaymentRefund {
  private readonly props: PaymentRefundProps;

  private constructor(props: PaymentRefundProps) {
    this.props = props;
  }

  static create(input: CreatePaymentRefundInput): Result<PaymentRefund, ValidationError> {
    if (!isValidAmount(input.amount))
      return err(invalid('The refund amount must be a decimal string'));
    if (compareAmounts(input.amount, '0.00') <= 0)
      return err(invalid('The refund must be more than zero'));
    const reason = input.reason.trim();
    if (reason.length > REFUND_LIMITS.reasonMaxLength)
      return err(
        invalid(`A refund reason can be at most ${REFUND_LIMITS.reasonMaxLength} characters`),
      );

    const now = new Date();
    return ok(
      new PaymentRefund({
        id: input.id,
        transactionId: input.transactionId,
        businessId: input.businessId,
        providerRefundId: null,
        idempotenceKey: input.id,
        amount: normalizeAmount(input.amount),
        currency: input.currency,
        status: 'pending',
        reason,
        createdAt: now,
        createdBy: input.createdBy,
        updatedAt: now,
        updatedBy: input.createdBy,
      }),
    );
  }

  static reconstitute(props: PaymentRefundProps): PaymentRefund {
    return new PaymentRefund(props);
  }

  /** Applies the provider's id and status. Status only moves forward. */
  applyProviderState(
    state: { providerRefundId: string; status: RefundStatus },
    updatedBy: string,
  ): PaymentRefund {
    const moves =
      state.status !== this.props.status && ALLOWED[this.props.status].includes(state.status);
    const status = moves ? state.status : this.props.status;
    if (status === this.props.status && this.props.providerRefundId === state.providerRefundId)
      return this;
    return new PaymentRefund({
      ...this.props,
      providerRefundId: state.providerRefundId,
      status,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /** The provider refused to create the refund. */
  fail(updatedBy: string): PaymentRefund {
    if (this.props.status !== 'pending') return this;
    return new PaymentRefund({
      ...this.props,
      status: 'canceled',
      updatedAt: new Date(),
      updatedBy,
    });
  }

  get id(): string {
    return this.props.id;
  }
  toProps(): PaymentRefundProps {
    return this.props;
  }
  get transactionId(): string {
    return this.props.transactionId;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get providerRefundId(): string | null {
    return this.props.providerRefundId;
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
  get status(): RefundStatus {
    return this.props.status;
  }
  get reason(): string {
    return this.props.reason;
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
}
