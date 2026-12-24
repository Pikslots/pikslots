import { m } from '$lib/paraglide/messages';
import { intlLocale } from '$lib/i18n/locale';
import type {
	BookingPaymentStatus,
	PaymentProviderStatus,
	PaymentKind,
	PaymentTransactionResponse,
	PaymentStatus,
	RefundStatus
} from '@pikslots/shared';
import type { BadgeVariant } from '$lib/components/ui/badge/index.js';

/** Formats a decimal amount from the API ("1500.00") in its currency, in the app locale. */
export function formatMoney(amount: string | number, currency: string): string {
	const value = typeof amount === 'number' ? amount : Number(amount);
	if (!Number.isFinite(value)) return String(amount);
	try {
		return new Intl.NumberFormat(intlLocale(), { style: 'currency', currency }).format(value);
	} catch {
		return `${value.toFixed(2)} ${currency}`;
	}
}

export const paymentStatusLabel: Record<PaymentStatus, () => string> = {
	pending: () => m.payments_status_pending(),
	waiting_for_capture: () => m.payments_status_waiting_for_capture(),
	succeeded: () => m.payments_status_succeeded(),
	canceled: () => m.payments_status_canceled()
};

export const paymentStatusVariant: Record<PaymentStatus, BadgeVariant> = {
	pending: 'outline',
	waiting_for_capture: 'secondary',
	succeeded: 'default',
	canceled: 'destructive'
};

export const bookingPaymentStatusLabel: Record<BookingPaymentStatus, () => string> = {
	pending: () => m.payments_booking_status_pending(),
	authorized: () => m.payments_booking_status_authorized(),
	paid: () => m.payments_booking_status_paid(),
	partially_refunded: () => m.payments_booking_status_partially_refunded(),
	refunded: () => m.payments_booking_status_refunded(),
	failed: () => m.payments_booking_status_failed()
};

export const bookingPaymentStatusVariant: Record<BookingPaymentStatus, BadgeVariant> = {
	pending: 'outline',
	authorized: 'secondary',
	paid: 'default',
	partially_refunded: 'secondary',
	refunded: 'outline',
	failed: 'destructive'
};

/** Colours for the small payment mark drawn on calendar events (outside Svelte). */
export const bookingPaymentStatusColor: Record<BookingPaymentStatus, string> = {
	pending: '#d97706',
	authorized: '#2563eb',
	paid: '#16a34a',
	partially_refunded: '#7c3aed',
	refunded: '#64748b',
	failed: '#dc2626'
};

export const BOOKING_PAYMENT_STATUSES: BookingPaymentStatus[] = [
	'pending',
	'authorized',
	'paid',
	'partially_refunded',
	'refunded',
	'failed'
];

export const PAYMENT_STATUSES: PaymentStatus[] = [
	'pending',
	'waiting_for_capture',
	'succeeded',
	'canceled'
];

export const refundStatusLabel: Record<RefundStatus, () => string> = {
	pending: () => m.payments_refund_status_pending(),
	succeeded: () => m.payments_refund_status_succeeded(),
	canceled: () => m.payments_refund_status_canceled()
};

export const paymentKindLabel: Record<PaymentKind, () => string> = {
	full: () => m.payments_kind_full(),
	deposit: () => m.payments_kind_deposit()
};

export const connectionStatusLabel: Record<PaymentProviderStatus, () => string> = {
	connected: () => m.payments_connection_connected(),
	disconnected: () => m.payments_connection_disconnected(),
	expired: () => m.payments_connection_expired(),
	error: () => m.payments_connection_error()
};

/** The card or wallet the customer paid with, as YooKassa names it. */
export function paymentMethodText(
	payment: Pick<PaymentTransactionResponse, 'paymentMethodTitle' | 'paymentMethod'>
) {
	return payment.paymentMethodTitle || payment.paymentMethod || '—';
}

/** Dates in the business's timezone, e.g. "12 Mar 2026, 14:30". */
export function formatPaymentDate(iso: string, timeZone: string): string {
	return new Intl.DateTimeFormat(intlLocale('en-GB'), {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone
	}).format(new Date(iso));
}
