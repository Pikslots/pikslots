import type {
  PaymentContact,
  PaymentCurrency,
  PaymentSettings,
  ProviderReceipt,
  ReceiptPaymentMode,
} from '@pikslots/domain';

/**
 * The 54-FZ receipt for a payment or a refund, or null when receipts are off.
 * YooKassa needs the customer's email or phone: the booking page asks for one
 * when receipts are on. Email wins when both are given.
 */
export function buildReceipt(
  settings: PaymentSettings,
  input: {
    contact: Pick<PaymentContact, 'email' | 'phone'>;
    description: string;
    amount: string;
    currency: PaymentCurrency;
    paymentMode: ReceiptPaymentMode;
  },
): ProviderReceipt | null {
  if (!settings.receipts.enabled) return null;
  const email = input.contact.email?.trim();
  const phone = input.contact.phone?.replace(/[^\d]/g, '');
  const customer = email ? { email } : phone ? { phone } : null;
  if (!customer) return null;
  return {
    customer,
    taxSystemCode: settings.receipts.taxSystemCode,
    items: [
      {
        description: input.description,
        quantity: '1.00',
        amount: { value: input.amount, currency: input.currency },
        vatCode: settings.receipts.vatCode,
        paymentSubject: settings.receipts.paymentSubject,
        paymentMode: input.paymentMode,
      },
    ],
  };
}

/** Receipts are on and the customer gave neither an email nor a phone. */
export function receiptContactMissing(
  settings: PaymentSettings,
  contact: { email?: string | null; phone?: string | null },
): boolean {
  return (
    settings.receipts.enabled &&
    !contact.email?.trim() &&
    !contact.phone?.trim()
  );
}
