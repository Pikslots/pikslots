<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { onDestroy, onMount, tick } from 'svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { Button } from '$lib/components/ui/button/index.js';
	import Loader from '@tabler/icons-svelte/icons/loader-2';
	import Lock from '@tabler/icons-svelte/icons/lock';
	import AlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import type { CheckoutPaymentResponse } from '@pikslots/shared';
	import { retryPublicPaymentMutationOptions } from '../../api/payment-transactions/public.payment.transactions';
	import { formatMoney } from '../../payments/payment-format';
	import { loadCheckoutWidget, paymentReturnUrl } from './yookassa-widget';

	let {
		checkout,
		brandColor,
		onCheckoutChange,
		onFinished
	}: {
		checkout: CheckoutPaymentResponse;
		brandColor: string;
		/** A new payment replaced the expired one (same booking). */
		onCheckoutChange: (checkout: CheckoutPaymentResponse) => void;
		/** The widget is done (paid, or gave up): check the payment's real status. */
		onFinished: (transactionId: string) => void;
	} = $props();

	const CONTAINER_ID = 'payment-form';

	type Phase = 'loading' | 'ready' | 'renewing' | 'script_failed' | 'unavailable' | 'renew_failed';
	let phase = $state<Phase>('loading');
	let declined = $state(false);
	let widget: YooMoneyCheckoutWidgetInstance | null = null;
	let destroyed = false;

	const retryMutation = createMutation(() => retryPublicPaymentMutationOptions());

	// ── Hold countdown ──────────────────────────────────────────────
	let now = $state(Date.now());
	const timer = setInterval(() => (now = Date.now()), 1000);
	const remainingMs = $derived(Math.max(0, new Date(checkout.holdExpiresAt).getTime() - now));
	const remainingText = $derived.by(() => {
		const total = Math.ceil(remainingMs / 1000);
		const minutes = Math.floor(total / 60);
		const seconds = total % 60;
		return `${minutes}:${seconds.toString().padStart(2, '0')}`;
	});
	let holdOver = false;
	$effect(() => {
		if (remainingMs === 0 && !holdOver) {
			holdOver = true;
			finish();
		}
	});

	function destroyWidget() {
		try {
			widget?.destroy();
		} catch {
			// already gone
		}
		widget = null;
	}

	function finish() {
		destroyWidget();
		onFinished(checkout.transactionId);
	}

	async function renew() {
		destroyWidget();
		phase = 'renewing';
		try {
			const next = await retryMutation.mutateAsync(checkout.transactionId);
			if (destroyed) return;
			onCheckoutChange(next);
			await tick();
			await render(next);
		} catch {
			if (!destroyed) phase = 'renew_failed';
		}
	}

	async function render(current: CheckoutPaymentResponse) {
		phase = phase === 'renewing' ? 'renewing' : 'loading';
		declined = false;
		try {
			await loadCheckoutWidget();
		} catch {
			if (!destroyed) phase = 'script_failed';
			return;
		}
		if (destroyed || !window.YooMoneyCheckoutWidget) return;

		destroyWidget();
		let renewing = false;
		const instance = new window.YooMoneyCheckoutWidget({
			confirmation_token: current.confirmationToken,
			return_url: paymentReturnUrl(current.transactionId),
			customization: { colors: { control_primary: brandColor }, modal: false },
			error_callback: (error) => {
				const code = error?.error;
				if ((code === 'token_expired' || code === 'invalid_token') && !renewing) {
					// The token can't be used again: ask for a new payment on the same booking
					renewing = true;
					void renew();
				} else if (code === 'no_payment_methods_to_display' || code === 'internal_service_error') {
					phase = 'unavailable';
				}
			}
		});
		instance.on('success', finish);
		instance.on('complete', finish);
		instance.on('fail', () => (declined = true));
		widget = instance;
		try {
			await instance.render(CONTAINER_ID);
			// error_callback may have changed the phase while rendering
			const now = phase as Phase;
			if (!destroyed && now !== 'unavailable' && now !== 'renewing') phase = 'ready';
		} catch {
			if (!destroyed && (phase as Phase) !== 'renewing') phase = 'unavailable';
		}
	}

	onMount(() => {
		void render(checkout);
	});

	onDestroy(() => {
		destroyed = true;
		clearInterval(timer);
		destroyWidget();
	});
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-col gap-1">
		<h2 class="text-lg font-semibold">{m.public_pay_title()}</h2>
		<p class="text-sm text-muted-foreground">
			{checkout.kind === 'deposit'
				? m.public_pay_deposit_due({ amount: formatMoney(checkout.amount, checkout.currency) })
				: m.public_pay_full_due({ amount: formatMoney(checkout.amount, checkout.currency) })}
		</p>
	</div>

	<div
		class="flex items-center justify-between gap-2 border px-3 py-2 text-xs"
		role="timer"
		aria-live="off"
	>
		<span class="text-muted-foreground">{m.public_pay_hold()}</span>
		<span class="font-semibold tabular-nums">{remainingText}</span>
	</div>

	{#if declined}
		<p class="text-sm text-destructive" role="alert">{m.public_pay_declined()}</p>
	{/if}

	{#if phase === 'loading' || phase === 'renewing'}
		<div class="flex items-center gap-2 py-6 text-sm text-muted-foreground">
			<Loader class="size-4 animate-spin" />
			{phase === 'renewing' ? m.public_pay_renewing() : m.public_pay_loading()}
		</div>
	{:else if phase === 'script_failed' || phase === 'unavailable' || phase === 'renew_failed'}
		<div class="flex flex-col items-start gap-3 border px-3 py-3" role="alert">
			<p class="flex items-start gap-2 text-sm">
				<AlertTriangle class="mt-0.5 size-4 shrink-0 text-destructive" />
				{phase === 'script_failed'
					? m.public_pay_script_failed()
					: phase === 'renew_failed'
						? m.public_pay_renew_failed()
						: m.public_pay_unavailable()}
			</p>
			{#if phase === 'renew_failed'}
				<Button size="sm" variant="outline" onclick={() => onFinished(checkout.transactionId)}>
					{m.public_pay_check_status()}
				</Button>
			{:else}
				<Button size="sm" variant="outline" onclick={() => render(checkout)}>
					{m.public_pay_try_again()}
				</Button>
			{/if}
		</div>
	{/if}

	<!-- YooKassa renders its payment form here -->
	<div
		id={CONTAINER_ID}
		class="min-h-0"
		class:hidden={phase !== 'ready' && phase !== 'loading'}
	></div>

	<p class="text-xs text-muted-foreground">{m.public_pay_popup_hint()}</p>
	<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
		<Lock class="size-3.5" />
		{m.public_pay_secure_note()}
	</p>
</div>
