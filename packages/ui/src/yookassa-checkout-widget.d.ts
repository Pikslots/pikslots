// The YooKassa checkout widget, loaded on the booking page's Pay step from
// YOOKASSA_WIDGET_SCRIPT_URL. Only the parts Pikslots uses are typed.
// https://yookassa.ru/developers/payment-acceptance/integration-scenarios/widget/basics

declare global {
	/** Codes YooKassa passes to `error_callback`. */
	type YooMoneyCheckoutWidgetErrorCode =
		| 'invalid_token'
		| 'token_expired'
		| 'no_payment_methods_to_display'
		| 'internal_service_error'
		| (string & {});

	interface YooMoneyCheckoutWidgetOptions {
		confirmation_token: string;
		/** Absolute URL the customer comes back to, e.g. after 3-D Secure. */
		return_url?: string;
		customization?: {
			/** false renders the form inline inside the container. */
			modal?: boolean;
			colors?: {
				control_primary?: string;
				control_primary_content?: string;
				background?: string;
				border?: string;
				text?: string;
				control_secondary?: string;
			};
		};
		error_callback?: (error: { error?: YooMoneyCheckoutWidgetErrorCode } | undefined) => void;
	}

	interface YooMoneyCheckoutWidgetInstance {
		/** Renders into the element with this id. */
		render(containerId: string): Promise<void>;
		on(event: 'success' | 'fail' | 'complete' | 'modal_close', handler: () => void): void;
		destroy(): void;
	}

	interface Window {
		YooMoneyCheckoutWidget?: new (
			options: YooMoneyCheckoutWidgetOptions
		) => YooMoneyCheckoutWidgetInstance;
	}
}

export {};
