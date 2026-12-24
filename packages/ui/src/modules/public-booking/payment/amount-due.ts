import type { PublicPaymentOptionsResponse } from '@pikslots/shared';

/**
 * What the customer will be asked to pay for a price (in major units), as an estimate
 * shown before booking. The server computes the real amount.
 */
export function amountDue(
	options: PublicPaymentOptionsResponse,
	price: number
): { amount: number; deposit: boolean } {
	if (options.amountMode !== 'deposit') return { amount: price, deposit: false };
	const value = Number(options.depositValue);
	if (!Number.isFinite(value) || value <= 0) return { amount: price, deposit: false };
	const deposit =
		options.depositType === 'percent' ? Math.round(price * value) / 100 : Math.min(value, price);
	return { amount: deposit, deposit: deposit < price };
}

/** Whether a booking for this price will take an online payment, given the customer's choice. */
export function takesPayment(
	options: PublicPaymentOptionsResponse | null | undefined,
	price: number,
	payNow: boolean
): boolean {
	if (!options?.enabled || price <= 0) return false;
	if (options.requirement === 'required') return true;
	return options.requirement === 'optional' && payNow;
}
