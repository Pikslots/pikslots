import type { PaymentSettings } from '@pikslots/domain';
import type { PaymentSettingsResponse } from '@pikslots/shared';

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export const PaymentSettingsResponseMapper = {
  settings(settings: PaymentSettings): PaymentSettingsResponse {
    return {
      onlinePaymentsEnabled: settings.onlinePaymentsEnabled,
      paymentRequirement: settings.paymentRequirement,
      paymentAmount: settings.paymentAmount,
      depositType: settings.depositType,
      depositValue: settings.depositValue,
      captureMode: settings.captureMode,
      pendingPaymentTimeoutMins: settings.pendingPaymentTimeoutMins,
      receipts: { ...settings.receipts },
      // never saved: the defaults
      updatedAt:
        settings.updatedAt.getTime() === 0 ? null : iso(settings.updatedAt),
    };
  },
};
