<!-- A payment provider's status as a small pill: green when it works, red when it needs attention. -->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import type { PaymentProviderStatus } from '@pikslots/shared';
	import { connectionStatusLabel } from '../payment-format';

	let { status, testMode = false }: { status: PaymentProviderStatus; testMode?: boolean } =
		$props();
</script>

<span class="inline-flex items-center gap-1.5">
	{#if status === 'connected'}
		<span
			class="inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
		>
			<span class="size-1.5 rounded-full bg-emerald-500"></span>
			{m.integrations_connected()}
		</span>
	{:else}
		<span
			class="inline-flex items-center gap-1 bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive"
		>
			<span class="size-1.5 rounded-full bg-destructive"></span>
			{connectionStatusLabel[status]()}
		</span>
	{/if}
	{#if testMode}
		<span class="border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
			{m.payments_test_mode()}
		</span>
	{/if}
</span>
