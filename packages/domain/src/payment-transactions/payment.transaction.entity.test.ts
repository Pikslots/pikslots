import { describe, expect, it } from 'vitest';
import type { ProviderPaymentState } from '../payment-providers/provider.messages';
import { PaymentRefund } from './payment.refund.entity';
import { PaymentTransaction } from './payment.transaction.entity';
import type { CreatePaymentTransactionInput } from './payment.transaction.entity';

function input(
  overrides: Partial<CreatePaymentTransactionInput> = {},
): CreatePaymentTransactionInput {
  return {
    id: 'payment_1',
    businessId: 'biz_1',
    providerId: 'conn_1',
    target: { kind: 'booking', bookingId: 'booking_1' },
    bookingRef: 'BK-1',
    contact: { firstName: 'Amina', lastName: 'Khan', email: 'amina@example.com', phone: null },
    providerName: 'yookassa',
    amount: '1500',
    currency: 'RUB',
    kind: 'full',
    capture: true,
    holdsSlot: true,
    testMode: true,
    holdExpiresAt: new Date('2026-06-16T10:00:00.000Z'),
    createdBy: 'customer_1',
    ...overrides,
  };
}

function created(overrides: Partial<CreatePaymentTransactionInput> = {}): PaymentTransaction {
  const result = PaymentTransaction.create(input(overrides));
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function state(overrides: Partial<ProviderPaymentState> = {}): ProviderPaymentState {
  return {
    status: 'succeeded',
    paid: true,
    amount: '1500.00',
    cancellationReason: null,
    paymentMethod: 'bank_card',
    paymentMethodTitle: 'Bank card *4477',
    captureExpiresAt: null,
    capturedAt: new Date('2026-06-16T09:05:00.000Z'),
    commission: '52.50',
    refundedAmount: '0.00',
    testMode: true,
    ...overrides,
  };
}

function applied(payment: PaymentTransaction, s: ProviderPaymentState): PaymentTransaction {
  const result = payment.applyProviderState(s, 'system');
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe('PaymentTransaction.create', () => {
  it('starts pending, with the payment id as its idempotence key', () => {
    const payment = created();
    expect(payment.status).toBe('pending');
    expect(payment.amount).toBe('1500.00');
    expect(payment.idempotenceKey).toBe('payment_1');
    expect(payment.refundedAmount).toBe('0.00');
  });

  it('refuses a zero or malformed amount', () => {
    expect(PaymentTransaction.create(input({ amount: '0' })).ok).toBe(false);
    expect(PaymentTransaction.create(input({ amount: '12.345' })).ok).toBe(false);
  });
});

describe('PaymentTransaction status changes', () => {
  it('allows the documented transitions only', () => {
    expect(PaymentTransaction.canMoveTo('pending', 'waiting_for_capture')).toBe(true);
    expect(PaymentTransaction.canMoveTo('waiting_for_capture', 'succeeded')).toBe(true);
    expect(PaymentTransaction.canMoveTo('pending', 'succeeded')).toBe(true);
    expect(PaymentTransaction.canMoveTo('pending', 'canceled')).toBe(true);
    expect(PaymentTransaction.canMoveTo('waiting_for_capture', 'canceled')).toBe(true);
    expect(PaymentTransaction.canMoveTo('succeeded', 'canceled')).toBe(false);
    expect(PaymentTransaction.canMoveTo('canceled', 'succeeded')).toBe(false);
    expect(PaymentTransaction.canMoveTo('succeeded', 'pending')).toBe(false);
  });

  it('applies a succeeded payment and records its details', () => {
    const paid = applied(created(), state());
    expect(paid.status).toBe('succeeded');
    expect(paid.paidAt?.toISOString()).toBe('2026-06-16T09:05:00.000Z');
    expect(paid.commission).toBe('52.50');
    expect(paid.bookingPaymentStatus).toBe('paid');
  });

  it('ignores a late or repeated event instead of going back', () => {
    const paid = applied(created(), state());
    const again = applied(paid, state({ status: 'waiting_for_capture' }));
    expect(again.status).toBe('succeeded');
    expect(applied(paid, state())).toBe(paid);
  });

  it('keeps a two-step payment waiting with its capture deadline', () => {
    const deadline = new Date('2026-06-23T09:00:00.000Z');
    const held = applied(
      created({ capture: false }),
      state({ status: 'waiting_for_capture', capturedAt: null, captureExpiresAt: deadline }),
    );
    expect(held.status).toBe('waiting_for_capture');
    expect(held.captureExpiresAt).toEqual(deadline);
    expect(held.paidAt).toBeNull();
    expect(held.bookingPaymentStatus).toBe('authorized');
  });

  it('refuses a provider state with a different amount', () => {
    expect(created().applyProviderState(state({ amount: '1.00' }), 'system').ok).toBe(false);
  });

  it('cannot be cancelled once it succeeded', () => {
    const paid = applied(created(), state());
    expect(paid.cancel('expired', 'system').ok).toBe(false);
    const pending = created().cancel('hold_expired', 'system');
    expect(pending.ok && pending.value.status).toBe('canceled');
  });

  it('knows when its hold has run out', () => {
    const payment = created();
    expect(payment.isHoldExpired(new Date('2026-06-16T09:59:00.000Z'))).toBe(false);
    expect(payment.isHoldExpired(new Date('2026-06-16T10:00:00.000Z'))).toBe(true);
  });
});

describe('PaymentTransaction refunds', () => {
  it('refunds up to the amount paid', () => {
    const paid = applied(created(), state());
    expect(paid.validateRefund('1500.01')).not.toBeNull();
    const partly = paid.recordRefund('500', 'user_1');
    if (!partly.ok) throw new Error(partly.error.message);
    expect(partly.value.refundedAmount).toBe('500.00');
    expect(partly.value.refundableAmount).toBe('1000.00');
    expect(partly.value.bookingPaymentStatus).toBe('partially_refunded');

    const fully = partly.value.recordRefund('1000.00', 'user_1');
    if (!fully.ok) throw new Error(fully.error.message);
    expect(fully.value.bookingPaymentStatus).toBe('refunded');
    expect(fully.value.validateRefund('0.01')).not.toBeNull();
  });

  it('only refunds succeeded payments', () => {
    expect(created().validateRefund('1.00')).not.toBeNull();
  });

  it('starts a refund pending and only moves it forward', () => {
    const result = PaymentRefund.create({
      id: 'refund_1',
      transactionId: 'payment_1',
      businessId: 'biz_1',
      amount: '10',
      currency: 'RUB',
      reason: ' Cancelled by customer ',
      createdBy: 'user_1',
    });
    if (!result.ok) throw new Error(result.error.message);
    const refund = result.value;
    expect(refund.reason).toBe('Cancelled by customer');
    const done = refund.applyProviderState(
      { providerRefundId: 'r1', status: 'succeeded' },
      'system',
    );
    expect(done.status).toBe('succeeded');
    expect(done.applyProviderState({ providerRefundId: 'r1', status: 'pending' }, 'system')).toBe(
      done,
    );
  });
});
