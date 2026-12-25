<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		InputOTP,
		InputOTPGroup,
		InputOTPSeparator,
		InputOTPSlot
	} from '$lib/components/ui/input-otp/index.js';
	import { CUSTOMER_MANAGE_BOOKING_CODE_LIMITS } from '@pikslots/shared';

	interface Props {
		open: boolean;
		maskedEmail: string;
		/** The confirm button's label, e.g. "Cancel booking". */
		confirmLabel: string;
		pending: boolean;
		resending: boolean;
		/** Shown under the code; empty hides it. */
		error: string;
		onSubmit: (code: string) => void;
		onResend: () => void;
	}

	let {
		open = $bindable(),
		maskedEmail,
		confirmLabel,
		pending,
		resending,
		error,
		onSubmit,
		onResend
	}: Props = $props();

	let code = $state('');

	// a closed dialog or a rejected code starts again from empty boxes
	$effect(() => {
		if (!open || error) code = '';
	});

	const complete = $derived(code.length === CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.length);

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (complete && !pending) onSubmit(code);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-sm">
		<form class="flex flex-col gap-5" onsubmit={handleSubmit}>
			<Dialog.Header>
				<Dialog.Title>{m.manage_booking_code_title()}</Dialog.Title>
				<Dialog.Description>
					{m.manage_booking_code_description({
						email: maskedEmail,
						minutes: CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.expiryInMins
					})}
				</Dialog.Description>
			</Dialog.Header>

			<div class="flex justify-center">
				<InputOTP bind:value={code} maxlength={CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.length}>
					{#snippet children({ cells })}
						<InputOTPGroup>
							{#each cells.slice(0, 3) as cell, i (i)}
								<InputOTPSlot {cell} class="size-11 text-base font-semibold" />
							{/each}
						</InputOTPGroup>
						<InputOTPSeparator />
						<InputOTPGroup>
							{#each cells.slice(3) as cell, i (i)}
								<InputOTPSlot {cell} class="size-11 text-base font-semibold" />
							{/each}
						</InputOTPGroup>
					{/snippet}
				</InputOTP>
			</div>

			{#if error}
				<p class="text-center text-sm text-destructive" role="alert">{error}</p>
			{/if}

			<Dialog.Footer class="flex-col gap-2 sm:flex-col">
				<Button type="submit" disabled={!complete || pending}>
					{pending ? m.common_loading() : confirmLabel}
				</Button>
				<Button type="button" variant="ghost" disabled={resending || pending} onclick={onResend}>
					{m.manage_booking_code_resend()}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
