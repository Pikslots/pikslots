import { err, ok } from '../shared';
import type { Result, ValidationError } from '../shared';
import type { SupportedCurrencies } from '../business/types';
import {
  compareAmounts,
  fromMinorUnits,
  isValidAmount,
  normalizeAmount,
  percentOf,
} from '../shared';
import type {
  PaymentProviderStatus,
  ReceiptPaymentMode,
  ReceiptPaymentSubject,
  ReceiptTaxSystemCode,
  ReceiptVatCode,
} from '../payment-providers/types';
import type {
  CaptureMode,
  DepositType,
  PaymentAmountMode,
  PaymentKind,
  PaymentRequirement,
} from './types';

/**
 * How long a booking waiting for payment holds its slot. YooKassa decides how
 * long a checkout widget token stays usable and doesn't publish it, so the hold
 * defaults to the longest the token lasts and can't be set longer. Measured
 * against a YooKassa test shop: change it here if YooKassa changes it.
 */
export const PAYMENT_HOLD_LIMITS = {
  minMinutes: 5,
  maxMinutes: 60,
  defaultMinutes: 60,
} as const;

export const PAYMENT_SETTINGS_LIMITS = {
  maxDepositPercent: 100,
  minDepositPercent: 1,
} as const;

export interface ReceiptSettings {
  readonly enabled: boolean;
  readonly vatCode: ReceiptVatCode;
  /** Only needed by some cash registers; null to leave it out. */
  readonly taxSystemCode: ReceiptTaxSystemCode | null;
  readonly paymentSubject: ReceiptPaymentSubject;
}

export interface PaymentSettingsProps {
  readonly businessId: string; // one row per business
  readonly onlinePaymentsEnabled: boolean;
  readonly paymentRequirement: PaymentRequirement;
  readonly paymentAmount: PaymentAmountMode;
  readonly depositType: DepositType;
  /** A fixed amount ("500.00") or a percentage ("30"), as decimal text. */
  readonly depositValue: string;
  readonly captureMode: CaptureMode;
  readonly pendingPaymentTimeoutMins: number;
  readonly receipts: ReceiptSettings;
  readonly updatedAt: Date;
  readonly updatedBy: string;
}

export type UpdatePaymentSettingsInput = Omit<PaymentSettingsProps, 'businessId' | 'updatedAt'>;

/** What can stop online payments being turned on. */
export interface PaymentSettingsContext {
  currency: SupportedCurrencies;
  /** Status of the business's connection, or null when there is none. */
  providerStatus: PaymentProviderStatus | null;
}

const invalid = (message: string): ValidationError => ({
  kind: 'validation',
  message,
  timestamp: new Date(),
});

/** The amount to charge for one booking, worked out on the server. */
export interface PaymentQuote {
  amount: string;
  kind: PaymentKind;
  receiptPaymentMode: ReceiptPaymentMode;
}

export class PaymentSettings {
  private readonly props: PaymentSettingsProps;

  private constructor(props: PaymentSettingsProps) {
    this.props = props;
  }

  /** The settings of a business that has never set them: everything off. */
  static defaults(businessId: string): PaymentSettings {
    return new PaymentSettings({
      businessId,
      onlinePaymentsEnabled: false,
      paymentRequirement: 'none',
      paymentAmount: 'full',
      depositType: 'percent',
      depositValue: '30',
      captureMode: 'immediate',
      pendingPaymentTimeoutMins: PAYMENT_HOLD_LIMITS.defaultMinutes,
      receipts: { enabled: false, vatCode: 1, taxSystemCode: null, paymentSubject: 'service' },
      updatedAt: new Date(0),
      updatedBy: 'system',
    });
  }

  static reconstitute(props: PaymentSettingsProps): PaymentSettings {
    return new PaymentSettings(props);
  }

  /**
   * Validates and applies new settings. Online payments can only be on for a
   * business that charges in roubles and has a working connection.
   */
  update(
    input: UpdatePaymentSettingsInput,
    context: PaymentSettingsContext,
  ): Result<PaymentSettings, ValidationError> {
    if (input.onlinePaymentsEnabled) {
      if (context.currency !== 'RUB')
        return err(invalid('Online payments with YooKassa need the business currency to be RUB'));
      if (context.providerStatus !== 'connected')
        return err(invalid('Connect a YooKassa shop before turning on online payments'));
      if (input.paymentRequirement === 'none')
        return err(invalid('Choose whether payment is optional or required'));
    }

    const timeout = input.pendingPaymentTimeoutMins;
    if (
      !Number.isInteger(timeout) ||
      timeout < PAYMENT_HOLD_LIMITS.minMinutes ||
      timeout > PAYMENT_HOLD_LIMITS.maxMinutes
    )
      return err(
        invalid(
          `The payment time limit must be from ${PAYMENT_HOLD_LIMITS.minMinutes} to ${PAYMENT_HOLD_LIMITS.maxMinutes} minutes`,
        ),
      );

    let depositValue = input.depositValue.trim();
    if (input.paymentAmount === 'deposit') {
      if (!isValidAmount(depositValue)) return err(invalid('The deposit must be a number'));
      if (input.depositType === 'percent') {
        const percent = Number(depositValue);
        if (
          percent < PAYMENT_SETTINGS_LIMITS.minDepositPercent ||
          percent > PAYMENT_SETTINGS_LIMITS.maxDepositPercent
        )
          return err(invalid('A deposit percentage must be from 1 to 100'));
      } else {
        if (compareAmounts(depositValue, '0.00') <= 0)
          return err(invalid('A fixed deposit must be more than zero'));
        depositValue = normalizeAmount(depositValue);
      }
    }

    return ok(
      new PaymentSettings({
        ...this.props,
        ...input,
        depositValue,
        receipts: { ...input.receipts },
        updatedAt: new Date(),
        updatedBy: input.updatedBy,
      }),
    );
  }

  /** Turns online payments off, e.g. when the connection is removed. */
  disable(updatedBy: string): PaymentSettings {
    if (!this.props.onlinePaymentsEnabled) return this;
    return new PaymentSettings({
      ...this.props,
      onlinePaymentsEnabled: false,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  /** Whether a booking page booking takes a payment. */
  get takesPayments(): boolean {
    return this.props.onlinePaymentsEnabled && this.props.paymentRequirement !== 'none';
  }

  /**
   * What to charge for a booking priced `priceInMinorUnits` (a service's or
   * class's `cost`, stored in kopecks). Null when there is nothing to charge (a
   * free service, or a deposit that rounds to zero). A deposit is never more
   * than the price.
   */
  quote(priceInMinorUnits: number): PaymentQuote | null {
    if (!Number.isSafeInteger(priceInMinorUnits) || priceInMinorUnits <= 0) return null;
    const full = fromMinorUnits(priceInMinorUnits);
    if (compareAmounts(full, '0.00') <= 0) return null;

    if (this.props.paymentAmount === 'full')
      return { amount: full, kind: 'full', receiptPaymentMode: 'full_payment' };

    const deposit =
      this.props.depositType === 'percent'
        ? percentOf(full, Number(this.props.depositValue))
        : normalizeAmount(this.props.depositValue);

    if (compareAmounts(deposit, '0.00') <= 0) return null;
    if (compareAmounts(deposit, full) >= 0)
      return { amount: full, kind: 'full', receiptPaymentMode: 'full_payment' };
    return { amount: deposit, kind: 'deposit', receiptPaymentMode: 'full_prepayment' };
  }

  /** When a hold that starts at `from` runs out. */
  holdExpiresAt(from: Date = new Date()): Date {
    return new Date(from.getTime() + this.props.pendingPaymentTimeoutMins * 60_000);
  }

  toProps(): PaymentSettingsProps {
    return this.props;
  }
  get businessId(): string {
    return this.props.businessId;
  }
  get onlinePaymentsEnabled(): boolean {
    return this.props.onlinePaymentsEnabled;
  }
  get paymentRequirement(): PaymentRequirement {
    return this.props.paymentRequirement;
  }
  get paymentAmount(): PaymentAmountMode {
    return this.props.paymentAmount;
  }
  get depositType(): DepositType {
    return this.props.depositType;
  }
  get depositValue(): string {
    return this.props.depositValue;
  }
  get captureMode(): CaptureMode {
    return this.props.captureMode;
  }
  get pendingPaymentTimeoutMins(): number {
    return this.props.pendingPaymentTimeoutMins;
  }
  get receipts(): ReceiptSettings {
    return this.props.receipts;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
}
