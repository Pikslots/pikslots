<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import {
		PAYMENT_TRANSACTION_INPUT_LIMITS,
		type PaymentTransactionResponse
	} from '@pikslots/shared';
	import { formatMoney } from '../payment-format';

	let {
		open = $bindable(false),
		payment,
		saving = false,
		onRefund
	}: {
		open: boolean;
		payment: PaymentTransactionResponse | null;
		saving?: boolean;
		/** `amount` is left out to refund everything that's left. */
		onRefund: (input: { amount?: string; reason: string }) => void;
	} = $props();

	let mode = $state<'full' | 'partial'>('full');
	let amount = $state('');
	let reason = $state('');

	$effect(() => {
		if (open) {
			mode = 'full';
			amount = '';
			reason = '';
		}
	});

	const refundable = $derived(Number(payment?.refundableAmount ?? 0));
	const parsedAmount = $derived(Number(amount.replace(',', '.')));
	const amountValid = $derived(
		mode === 'full' ||
			(/^\d+([.,]\d{1,2})?$/.test(amount.trim()) && parsedAmount > 0 && parsedAmount <= refundable)
	);
	const reasonValid = $derived(
		reason.trim().length > 0 &&
			reason.length <= PAYMENT_TRANSACTION_INPUT_LIMITS.refundReasonMaxLength
	);

	function submit() {
		if (!payment || !amountValid || !reasonValid || saving) return;
		onRefund({
			amount: mode === 'partial' ? parsedAmount.toFixed(2) : undefined,
			reason: reason.trim()
		});
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-sm">
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold">{m.payments_refund_title()}</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{payment
					? m.payments_refund_description({
							amount: formatMoney(payment.refundableAmount, payment.currency)
						})
					: ''}
			</Dialog.Description>
		</Dialog.Header>

		{#if payment}
			<div class="flex flex-col gap-4">
				<div class="flex gap-1" role="radiogroup" aria-label={m.payments_refund_amount()}>
					<Button
						size="sm"
						variant={mode === 'full' ? 'secondary' : 'ghost'}
						role="radio"
						aria-checked={mode === 'full'}
						onclick={() => (mode = 'full')}
					>
						{m.payments_refund_full()}
					</Button>
					<Button
						size="sm"
						variant={mode === 'partial' ? 'secondary' : 'ghost'}
						role="radio"
						aria-checked={mode === 'partial'}
						onclick={() => (mode = 'partial')}
					>
						{m.payments_refund_partial()}
					</Button>
				</div>

				{#if mode === 'partial'}
					<div class="flex flex-col gap-1">
						<Label for="refund-amount" class="text-xs">{m.payments_refund_amount()}</Label>
						<Input
							id="refund-amount"
							inputmode="decimal"
							bind:value={amount}
							placeholder="0.00"
							aria-invalid={amount !== '' && !amountValid}
							class="text-xs"
						/>
						<span class="text-xs text-muted-foreground">
							{m.payments_refund_max({ amount: formatMoney(refundable, payment.currency) })}
						</span>
						{#if amount !== '' && !amountValid}
							<span class="text-xs text-destructive" role="alert">
								{m.payments_refund_amount_invalid()}
							</span>
						{/if}
					</div>
				{/if}

				<div class="flex flex-col gap-1">
					<Label for="refund-reason" class="text-xs">{m.payments_refund_reason()}</Label>
					<Textarea
						id="refund-reason"
						bind:value={reason}
						maxlength={PAYMENT_TRANSACTION_INPUT_LIMITS.refundReasonMaxLength}
						placeholder={m.payments_refund_reason_placeholder()}
						class="text-xs"
					/>
				</div>
			</div>
		{/if}

		<Dialog.Footer class="flex justify-end gap-2">
			<Button variant="outline" size="sm" disabled={saving} onclick={() => (open = false)}>
				{m.common_cancel()}
			</Button>
			<Button
				variant="destructive"
				size="sm"
				disabled={!payment || !amountValid || !reasonValid || saving}
				onclick={submit}
			>
				{saving ? m.payments_refunding() : m.payments_refund()}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
