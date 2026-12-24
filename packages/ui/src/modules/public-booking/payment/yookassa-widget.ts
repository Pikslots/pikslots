import { YOOKASSA_WIDGET_SCRIPT_URL } from '@pikslots/shared';

let loading: Promise<void> | null = null;

/**
 * Injects YooKassa's checkout widget script once, on the Pay step only, and resolves
 * when `window.YooMoneyCheckoutWidget` is ready. A failed load can be retried.
 */
export function loadCheckoutWidget(): Promise<void> {
	if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
	if (window.YooMoneyCheckoutWidget) return Promise.resolve();
	if (loading) return loading;

	loading = new Promise<void>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(
			`script[src="${YOOKASSA_WIDGET_SCRIPT_URL}"]`
		);
		const script = existing ?? document.createElement('script');
		const fail = () => {
			script.remove();
			loading = null;
			reject(new Error('The YooKassa checkout widget did not load'));
		};
		script.addEventListener('load', () => (window.YooMoneyCheckoutWidget ? resolve() : fail()));
		script.addEventListener('error', fail);
		if (!existing) {
			script.src = YOOKASSA_WIDGET_SCRIPT_URL;
			script.async = true;
			document.head.appendChild(script);
		}
	});
	return loading;
}

/** The booking page's own URL with `?payment=<id>`, where YooKassa sends the customer back. */
export function paymentReturnUrl(transactionId: string): string {
	const url = new URL(window.location.href);
	url.search = '';
	url.hash = '';
	url.searchParams.set('payment', transactionId);
	return url.toString();
}
