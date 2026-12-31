import { PaymentSettings } from '@pikslots/domain';
import type { ReceiptTaxSystemCode, ReceiptVatCode } from '@pikslots/domain';
import type {
  PaymentSettingsTableInsert,
  PaymentSettingsTableSelect,
} from '../../../shared/database/schema/payment.settings.table';

export const PaymentSettingsMapper = {
  toDomain(row: PaymentSettingsTableSelect): PaymentSettings {
    return PaymentSettings.reconstitute({
      businessId: row.business_id,
      onlinePaymentsEnabled: row.online_payments_enabled,
      paymentRequirement: row.payment_requirement,
      paymentAmount: row.payment_amount,
      depositType: row.deposit_type,
      depositValue: row.deposit_value,
      captureMode: row.capture_mode,
      pendingPaymentTimeoutMins: row.pending_payment_timeout_mins,
      receipts: {
        enabled: row.receipts_enabled,
        vatCode: row.vat_code as ReceiptVatCode,
        taxSystemCode: row.tax_system_code as ReceiptTaxSystemCode | null,
        paymentSubject: 'service',
      },
      updatedAt: row.updated_at,
      updatedBy: row.updated_by,
    });
  },

  toPersistence(settings: PaymentSettings): PaymentSettingsTableInsert {
    return {
      business_id: settings.businessId,
      online_payments_enabled: settings.onlinePaymentsEnabled,
      payment_requirement: settings.paymentRequirement,
      payment_amount: settings.paymentAmount,
      deposit_type: settings.depositType,
      deposit_value: settings.depositValue,
      capture_mode: settings.captureMode,
      pending_payment_timeout_mins: settings.pendingPaymentTimeoutMins,
      receipts_enabled: settings.receipts.enabled,
      vat_code: settings.receipts.vatCode,
      tax_system_code: settings.receipts.taxSystemCode,
      payment_subject: settings.receipts.paymentSubject,
      updated_at: settings.updatedAt,
      updated_by: settings.updatedBy,
    };
  },
};
