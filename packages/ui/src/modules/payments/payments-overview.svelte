<!--
	Payments: a way to connect a provider while none is connected, then every payment and
	refund. Used on the Payments page, with a link to the payment settings, and as
	Settings → Payments → Payment history.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import Settings from '@tabler/icons-svelte/icons/settings';
	import { createQuery } from '@tanstack/svelte-query';
	import { businessStore } from '../core/store/business.svelte';
	import { paymentProviderSetupQueryOptions } from '../api/payment-providers/business.payment.providers';
	import TransactionsList from './components/transactions-list.svelte';
	import PaymentsHero from './components/payments-hero.svelte';
	import YooKassaIntegrationDialog from './yookassa/yookassa-integration-dialog.svelte';

	let {
		title = m.nav_payments(),
		showSettingsLink = true
	}: { title?: string; showSettingsLink?: boolean } = $props();

	const business = $derived(businessStore.selectedBusiness);
	const businessId = $derived(business?.id ?? '');
	const timeZone = $derived(
		business?.locationDetails.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone
	);

	const setupQuery = createQuery(() => paymentProviderSetupQueryOptions(businessId));
	const provider = $derived(setupQuery.data?.provider ?? null);
	const connected = $derived(!!provider && provider.status !== 'disconnected');

	let yookassaOpen = $state(false);
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<div class="flex flex-col gap-1">
			<h1 class="text-base font-semibold">{title}</h1>
			<p class="text-xs text-muted-foreground">{m.payments_history_subtitle()}</p>
		</div>
		{#if showSettingsLink}
			<Button
				variant="outline"
				size="sm"
				href={resolve('/home/settings/payments/booking-page-payments')}
			>
				<Settings size={14} />
				{m.payments_open_settings()}
			</Button>
		{/if}
	</div>

	<div class="flex flex-col gap-6 px-4 py-4 sm:px-6">
		{#if setupQuery.isPending && businessId}
			<Skeleton class="h-56 w-full" />
		{:else if setupQuery.isSuccess && !connected}
			<PaymentsHero
				currency={business?.locationDetails?.currency || 'USD'}
				disabled={!business}
				onconnect={() => (yookassaOpen = true)}
			/>
		{/if}

		{#if business}
			<TransactionsList businessId={business.id} {timeZone} />
		{/if}
	</div>
</div>

<YooKassaIntegrationDialog bind:open={yookassaOpen} />
