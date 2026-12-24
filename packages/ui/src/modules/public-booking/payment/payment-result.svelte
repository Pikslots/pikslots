<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { Button } from '$lib/components/ui/button/index.js';
	import Loader from '@tabler/icons-svelte/icons/loader-2';
	import Check from '@tabler/icons-svelte/icons/check';
	import X from '@tabler/icons-svelte/icons/x';
	import Clock from '@tabler/icons-svelte/icons/clock';
	import type { CheckoutPaymentResponse, PublicPaymentStatusResponse } from '@pikslots/shared';
	import {
		getPublicPaymentStatus,
		retryPublicPaymentMutationOptions
	} from '../../api/payment-transactions/public.payment.transactions';
	import { formatMoney } from '../../payments/payment-format';
	import PaymentStep from './payment-step.svelte';

	let {
		transactionId: initialTransactionId,
		brandColor,
		buttonStyle = '',
		paid,
		onDone
	}: {
		transactionId: string;
		brandColor: string;
		/** Inline style for the main button, in the booking page's brand. */
		buttonStyle?: string;
		/** Shown under the "paid" message, e.g. the booking's details. */
		paid?: Snippet<[PublicPaymentStatusResponse]>;
		onDone: () => void;
	} = $props();

	const POLL_EVERY_MS = 2000;
	const POLL_FOR_MS = 60_000;

	type Phase = 'checking' | 'paid' | 'waiting' | 'failed' | 'released' | 'error' | 'paying';

	// svelte-ignore state_referenced_locally
	let transactionId = $state(initialTransactionId);
	let phase = $state<Phase>('checking');
	let status = $state<PublicPaymentStatusResponse | null>(null);
	let checkout = $state<CheckoutPaymentResponse | null>(null);
	let timeout: ReturnType<typeof setTimeout> | null = null;
	let stopped = false;

	const retryMutation = createMutation(() => retryPublicPaymentMutationOptions());

	function classify(result: PublicPaymentStatusResponse): Phase | null {
		if (result.released) return 'released';
		if (result.status === 'succeeded' || result.status === 'waiting_for_capture') return 'paid';
		if (result.status === 'canceled') return 'failed';
		return null; // still pending
	}

	function poll() {
		if (timeout) clearTimeout(timeout);
		phase = 'checking';
		const startedAt = Date.now();
		let failures = 0;

		const tickOnce = async () => {
			if (stopped) return;
			try {
				const result = await getPublicPaymentStatus(transactionId);
				if (stopped) return;
				status = result;
				failures = 0;
				const done = classify(result);
				if (done) {
					phase = done;
					return;
				}
			} catch {
				failures += 1;
				if (failures >= 3) {
					phase = 'error';
					return;
				}
			}
			if (Date.now() - startedAt >= POLL_FOR_MS) {
				phase = 'waiting';
				return;
			}
			timeout = setTimeout(tickOnce, POLL_EVERY_MS);
		};
		void tickOnce();
	}

	async function payAgain() {
		try {
			checkout = await retryMutation.mutateAsync(transactionId);
			phase = 'paying';
		} catch (error) {
			const message = (error as { response?: { data?: { message?: string } } })?.response?.data
				?.message;
			// Already paid or released in the meantime: show where it stands
			if (message) poll();
			else phase = 'error';
		}
	}

	function handleFinished(nextTransactionId: string) {
		transactionId = nextTransactionId;
		checkout = null;
		poll();
	}

	onMount(poll);
	onDestroy(() => {
		stopped = true;
		if (timeout) clearTimeout(timeout);
	});

	const amountText = $derived(status ? formatMoney(status.amount, status.currency) : '');
</script>

{#if phase === 'paying' && checkout}
	<PaymentStep
		{checkout}
		{brandColor}
		onCheckoutChange={(next) => (checkout = next)}
		onFinished={handleFinished}
	/>
{:else}
	<div class="flex flex-col items-center gap-4 py-6 text-center" aria-live="polite">
		{#if phase === 'checking'}
			<Loader class="size-8 animate-spin text-muted-foreground" />
			<p class="text-lg font-semibold">{m.public_pay_result_checking()}</p>
			<p class="text-sm text-muted-foreground">{m.public_pay_result_checking_hint()}</p>
		{:else if phase === 'paid' && status}
			<div
				class="flex size-12 items-center justify-center rounded-full text-white"
				style="background-color: {brandColor}"
			>
				<Check class="size-6" />
			</div>
			<p class="text-lg font-semibold">
				{status.status === 'waiting_for_capture'
					? m.public_pay_result_authorized({ amount: amountText })
					: m.public_pay_result_paid({ amount: amountText })}
			</p>
			{#if paid}
				{@render paid(status)}
			{:else}
				<p class="text-sm text-muted-foreground">
					{m.public_pay_result_reference({ ref: status.bookingRef })}
				</p>
				<Button class="mt-2" style={buttonStyle} onclick={onDone}
					>{m.public_pay_result_done()}</Button
				>
			{/if}
		{:else if phase === 'waiting'}
			<Clock class="size-8 text-muted-foreground" />
			<p class="text-lg font-semibold">{m.public_pay_result_waiting()}</p>
			<p class="max-w-sm text-sm text-muted-foreground">{m.public_pay_result_waiting_hint()}</p>
			<div class="flex gap-2">
				<Button variant="outline" onclick={poll}>{m.public_pay_check_status()}</Button>
				<Button variant="ghost" onclick={onDone}>{m.public_pay_result_done()}</Button>
			</div>
		{:else if phase === 'failed'}
			<div class="flex size-12 items-center justify-center rounded-full bg-destructive/10">
				<X class="size-6 text-destructive" />
			</div>
			<p class="text-lg font-semibold">{m.public_pay_result_failed()}</p>
			<p class="max-w-sm text-sm text-muted-foreground">{m.public_pay_result_failed_hint()}</p>
			<div class="flex gap-2">
				<Button style={buttonStyle} disabled={retryMutation.isPending} onclick={payAgain}>
					{retryMutation.isPending ? m.public_pay_loading() : m.public_pay_try_again()}
				</Button>
				<Button variant="ghost" onclick={onDone}>{m.public_pay_result_done()}</Button>
			</div>
		{:else if phase === 'released'}
			<div class="flex size-12 items-center justify-center rounded-full bg-destructive/10">
				<X class="size-6 text-destructive" />
			</div>
			<p class="text-lg font-semibold">{m.public_pay_result_released()}</p>
			<p class="max-w-sm text-sm text-muted-foreground">{m.public_pay_result_released_hint()}</p>
			<Button style={buttonStyle} onclick={onDone}>{m.public_pay_result_book_again()}</Button>
		{:else}
			<X class="size-8 text-destructive" />
			<p class="text-lg font-semibold">{m.public_pay_result_error()}</p>
			<div class="flex gap-2">
				<Button variant="outline" onclick={poll}>{m.public_pay_check_status()}</Button>
				<Button variant="ghost" onclick={onDone}>{m.public_pay_result_done()}</Button>
			</div>
		{/if}
	</div>
{/if}
