<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import Search from '@tabler/icons-svelte/icons/search';
	import type { Component } from 'svelte';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { businessStore } from '../core/store/business.svelte';
	import {
		paymentProviderSetupKey,
		paymentProviderSetupQueryOptions
	} from '../api/payment-providers/business.payment.providers';
	import IntegrationCard from './integration-card.svelte';
	import UmamiLogo from './umami/umami-logo.svelte';
	import UmamiIntegrationDialog from './umami/umami-integration-dialog.svelte';
	import YooKassaLogo from '../payments/yookassa/yookassa-logo.svelte';
	import YooKassaIntegrationDialog from '../payments/yookassa/yookassa-integration-dialog.svelte';

	type Category = 'analytics' | 'payments';

	const business = $derived(businessStore.selectedBusiness);
	const umamiConnected = $derived(!!business?.analytics?.umami?.websiteId);

	const setupQuery = createQuery(() => paymentProviderSetupQueryOptions(business?.id ?? ''));
	const yookassa = $derived(setupQuery.data?.provider ?? null);
	const yookassaConnected = $derived(!!yookassa && yookassa.status !== 'disconnected');

	let umamiOpen = $state(false);
	let yookassaOpen = $state(false);

	// Coming back from YooKassa's OAuth screen: `yookassa=connected|error&reason=…`,
	// read once and then removed.
	const queryClient = useQueryClient();
	const oauthReasonText: Record<string, () => string> = {
		access_denied: () => m.payments_oauth_error_access_denied(),
		invalid_state: () => m.payments_oauth_error_invalid_state(),
		exchange_failed: () => m.payments_oauth_error_exchange_failed(),
		already_connected: () => m.payments_oauth_error_already_connected()
	};

	onMount(() => {
		const result = page.url.searchParams.get('yookassa');
		if (!result) return;
		if (result === 'connected') {
			toast.success(m.payments_oauth_connected());
			void queryClient.invalidateQueries({
				queryKey: paymentProviderSetupKey(business?.id ?? '')
			});
			yookassaOpen = true;
		} else {
			const reason = page.url.searchParams.get('reason') ?? '';
			toast.error(oauthReasonText[reason]?.() ?? m.payments_oauth_error_generic());
		}
		void goto(resolve('/home/integrations'), {
			replaceState: true,
			keepFocus: true,
			noScroll: true
		});
	});

	let search = $state('');
	let category = $state<'all' | Category>('all');

	const categories = $derived<{ id: Category; label: string }[]>([
		{ id: 'analytics', label: m.integrations_analytics_title() },
		{ id: 'payments', label: m.integrations_payments_title() }
	]);

	const apps = $derived<
		{
			id: string;
			category: Category;
			name: string;
			description: string;
			connected: boolean;
			attention: boolean;
			logo: Component<{ class?: string }>;
			logoClass: string;
			open: () => void;
		}[]
	>([
		{
			id: 'umami',
			category: 'analytics',
			name: 'Umami',
			description: m.integrations_umami_card_description(),
			connected: umamiConnected,
			attention: false,
			logo: UmamiLogo,
			logoClass: 'size-6 text-foreground',
			open: () => (umamiOpen = true)
		},
		{
			id: 'yookassa',
			category: 'payments',
			name: 'YooKassa',
			description: m.integrations_yookassa_card_description(),
			connected: yookassaConnected,
			attention: yookassaConnected && yookassa?.status !== 'connected',
			logo: YooKassaLogo,
			logoClass: 'size-7',
			open: () => (yookassaOpen = true)
		}
	]);

	const matching = $derived.by(() => {
		const query = search.trim().toLowerCase();
		return apps.filter(
			(app) =>
				(category === 'all' || app.category === category) &&
				(!query ||
					app.name.toLowerCase().includes(query) ||
					app.description.toLowerCase().includes(query))
		);
	});

	const sections = $derived(
		categories
			.map((item) => ({ ...item, apps: matching.filter((app) => app.category === item.id) }))
			.filter((item) => item.apps.length > 0)
	);
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-col gap-1 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.nav_integrations()}</h1>
		<p class="text-xs text-muted-foreground">{m.integrations_subtitle()}</p>
	</div>

	<div class="flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
		<div class="flex flex-col gap-4">
			<div class="relative w-full max-w-xs">
				<Search
					size={16}
					class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
				/>
				<Input
					type="search"
					bind:value={search}
					placeholder={m.integrations_search_placeholder()}
					aria-label={m.integrations_search_placeholder()}
					class="h-9 pl-9 text-sm"
				/>
			</div>

			<Tabs.Root bind:value={category}>
				<Tabs.List
					variant="line"
					class="-mx-3 h-auto max-w-full justify-start rounded-none bg-transparent pb-0 *:flex-none"
				>
					<Tabs.Trigger value="all" class="cursor-pointer rounded-none px-3 text-muted-foreground">
						{m.integrations_tab_all()}
					</Tabs.Trigger>
					{#each categories as item (item.id)}
						<Tabs.Trigger
							value={item.id}
							class="cursor-pointer rounded-none px-3 text-muted-foreground"
						>
							{item.label}
						</Tabs.Trigger>
					{/each}
				</Tabs.List>
			</Tabs.Root>
		</div>

		{#each sections as section (section.id)}
			<section class="flex flex-col gap-3">
				<h2 class="text-sm font-semibold">{section.label}</h2>
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
					{#each section.apps as app (app.id)}
						<IntegrationCard
							name={app.name}
							description={app.description}
							connected={app.connected}
							attention={app.attention}
							onclick={app.open}
						>
							{#snippet logo()}
								<app.logo class={app.logoClass} />
							{/snippet}
						</IntegrationCard>
					{/each}
				</div>
			</section>
		{:else}
			<p class="py-16 text-center text-sm text-muted-foreground">{m.integrations_no_results()}</p>
		{/each}
	</div>
</div>

<UmamiIntegrationDialog bind:open={umamiOpen} />
<YooKassaIntegrationDialog bind:open={yookassaOpen} />
