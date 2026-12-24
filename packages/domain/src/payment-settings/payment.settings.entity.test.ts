import { describe, expect, it } from 'vitest';
import { PaymentSettings, PAYMENT_HOLD_LIMITS } from './payment.settings.entity';
import type { UpdatePaymentSettingsInput } from './payment.settings.entity';

describe('PaymentSettings', () => {
  const settingsInput = (
    overrides: Partial<UpdatePaymentSettingsInput> = {},
  ): UpdatePaymentSettingsInput => ({
    onlinePaymentsEnabled: true,
    paymentRequirement: 'required',
    paymentAmount: 'full',
    depositType: 'percent',
    depositValue: '30',
    captureMode: 'immediate',
    pendingPaymentTimeoutMins: PAYMENT_HOLD_LIMITS.defaultMinutes,
    receipts: { enabled: false, vatCode: 1, taxSystemCode: null, paymentSubject: 'service' },
    updatedBy: 'user_1',
    ...overrides,
  });
  const rub = { currency: 'RUB' as const, providerStatus: 'connected' as const };

  it('defaults the hold to the longest the widget token lasts', () => {
    expect(PaymentSettings.defaults('biz_1').pendingPaymentTimeoutMins).toBe(
      PAYMENT_HOLD_LIMITS.maxMinutes,
    );
  });

  it('only turns payments on for RUB businesses with a working provider', () => {
    const defaults = PaymentSettings.defaults('biz_1');
    expect(defaults.update(settingsInput(), { ...rub, currency: 'USD' }).ok).toBe(false);
    expect(defaults.update(settingsInput(), { ...rub, providerStatus: null }).ok).toBe(false);
    expect(defaults.update(settingsInput(), { ...rub, providerStatus: 'expired' }).ok).toBe(false);
    expect(defaults.update(settingsInput(), rub).ok).toBe(true);
  });

  it('caps the hold at the widget token lifetime', () => {
    const defaults = PaymentSettings.defaults('biz_1');
    const tooLong = settingsInput({
      pendingPaymentTimeoutMins: PAYMENT_HOLD_LIMITS.maxMinutes + 1,
    });
    expect(defaults.update(tooLong, rub).ok).toBe(false);
  });

  it('quotes the full price or a deposit, never more than the price', () => {
    const defaults = PaymentSettings.defaults('biz_1');
    const full = defaults.update(settingsInput(), rub);
    if (!full.ok) throw new Error(full.error.message);
    expect(full.value.quote(150000)).toEqual({
      amount: '1500.00',
      kind: 'full',
      receiptPaymentMode: 'full_payment',
    });
    expect(full.value.quote(0)).toBeNull();
    // cost is stored in kopecks: 150000 is 1500 roubles
    expect(full.value.quote(99)?.amount).toBe('0.99');

    const percent = defaults.update(settingsInput({ paymentAmount: 'deposit' }), rub);
    if (!percent.ok) throw new Error(percent.error.message);
    expect(percent.value.quote(150000)).toEqual({
      amount: '450.00',
      kind: 'deposit',
      receiptPaymentMode: 'full_prepayment',
    });

    const fixed = defaults.update(
      settingsInput({ paymentAmount: 'deposit', depositType: 'fixed', depositValue: '2000' }),
      rub,
    );
    if (!fixed.ok) throw new Error(fixed.error.message);
    expect(fixed.value.quote(150000)?.kind).toBe('full');
    expect(fixed.value.quote(500000)?.amount).toBe('2000.00');
  });
});
