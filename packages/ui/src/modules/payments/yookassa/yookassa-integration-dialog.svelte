<!--
	YooKassa as an integration: what it does, how to connect it, and once connected the
	shop's connection. Opened from Integrations, from Payments and from the payment settings.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { resolve } from '$app/paths';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { ConfirmDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import CreditCard from '@tabler/icons-svelte/icons/credit-card';
	import Wallet from '@tabler/icons-svelte/icons/wallet';
	import ClockPause from '@tabler/icons-svelte/icons/clock-pause';
	import ReceiptRefund from '@tabler/icons-svelte/icons/receipt-refund';
	import Receipt from '@tabler/icons-svelte/icons/receipt';
	import BuildingBank from '@tabler/icons-svelte/icons/building-bank';
	import Key from '@tabler/icons-svelte/icons/key';
	import Bell from '@tabler/icons-svelte/icons/bell';
	import Flask from '@tabler/icons-svelte/icons/flask';
	import ExternalLink from '@tabler/icons-svelte/icons/external-link';
	import InfoCircle from '@tabler/icons-svelte/icons/info-circle';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { businessStore } from '../../core/store/business.svelte';
	import {
		disconnectYooKassaMutationOptions,
		paymentProviderSetupKey,
		paymentProviderSetupQueryOptions
	} from '../../api/payment-providers/business.payment.providers';
	import {
		paymentSettingsKey,
		paymentSettingsQueryOptions
	} from '../../api/payment-settings/business.payment.settings';
	import YooKassaLogo from './yookassa-logo.svelte';
	import YooKassaConnection from './yookassa-connection.svelte';
	import YooKassaConnectDialog from './yookassa-connect-dialog.svelte';
	import ProviderStatusBadge from './provider-status-badge.svelte';
	import { YOOKASSA_LINKS } from './yookassa';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const business = $derived(businessStore.selectedBusiness);
	const businessId = $derived(business?.id ?? '');
	const timeZone = $derived(
		business?.locationDetails.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone
	);

	const queryClient = useQueryClient();
	const setupQuery = createQuery(() => ({
		...paymentProviderSetupQueryOptions(businessId),
		enabled: !!businessId && open
	}));
	const settingsQuery = createQuery(() => ({
		...paymentSettingsQueryOptions(businessId),
		enabled: !!businessId && open
	}));
	const setup = $derived(setupQuery.data);
	const provider = $derived(setup?.provider ?? null);
	const connected = $derived(!!provider && provider.status !== 'disconnected');
	const currency = $derived(settingsQuery.data?.currency);
	const currencyOk = $derived(currency === 'RUB');

	let tab = $state<'about' | 'instructions' | 'connection'>('about');
	// Each time the dialog opens it starts on the connection when there is one.
	$effect(() => {
		if (open) tab = connected ? 'connection' : 'about';
	});

	let connectOpen = $state(false);
	let disconnectOpen = $state(false);

	const disconnectMutation = createMutation(() => ({
		...disconnectYooKassaMutationOptions(),
		onSuccess: () => {
			toast.success(m.payments_disconnected_toast());
			disconnectOpen = false;
			tab = 'about';
			void queryClient.invalidateQueries({ queryKey: paymentProviderSetupKey(businessId) });
			// disconnecting turns online payments off
			void queryClient.invalidateQueries({ queryKey: paymentSettingsKey(businessId) });
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_action_failed())
	}));

	const features = $derived([
		{ icon: CreditCard, text: m.integrations_yookassa_feature_methods() },
		{ icon: Wallet, text: m.integrations_yookassa_feature_deposit() },
		{ icon: ClockPause, text: m.integrations_yookassa_feature_capture() },
		{ icon: ReceiptRefund, text: m.integrations_yookassa_feature_refunds() },
		{ icon: Receipt, text: m.integrations_yookassa_feature_receipts() },
		{ icon: BuildingBank, text: m.integrations_yookassa_feature_payout() }
	]);

	const steps = $derived([
		{
			title: m.integrations_yookassa_step_keys_title(),
			body: m.integrations_yookassa_step_keys_body()
		},
		{
			title: m.integrations_yookassa_step_secret_title(),
			body: m.integrations_yookassa_step_secret_body()
		},
		{
			title: m.integrations_yookassa_step_connect_title(),
			body: m.integrations_yookassa_step_connect_body()
		},
		{
			title: m.integrations_yookassa_step_webhook_title(),
			body: m.integrations_yookassa_step_webhook_body()
		}
	]);

	const helpLinks = $derived([
		{ icon: Key, label: m.integrations_yookassa_help_api_keys(), href: YOOKASSA_LINKS.apiKeys },
		{ icon: Bell, label: m.integrations_yookassa_help_webhooks(), href: YOOKASSA_LINKS.webhooks },
		{ icon: Flask, label: m.integrations_yookassa_help_test_shop(), href: YOOKASSA_LINKS.testShop }
	]);
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex h-[min(40rem,90svh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
		<!-- Header -->
		<div class="flex items-center gap-4 border-b bg-muted/40 px-6 py-6 pr-12 sm:px-8">
			<div class="flex size-14 shrink-0 items-center justify-center border bg-background shadow-sm">
				<YooKassaLogo class="size-9" />
			</div>
			<div class="flex min-w-0 flex-col gap-0.5">
				<div class="flex items-center gap-2">
					<Dialog.Title class="text-lg font-semibold">YooKassa</Dialog.Title>
					{#if provider && connected}
						<ProviderStatusBadge status={provider.status} testMode={provider.testMode} />
					{/if}
				</div>
				<Dialog.Description class="text-sm text-muted-foreground">
					{m.payments_yookassa_description()}
				</Dialog.Description>
			</div>
		</div>

		<div
			class="no-scrollbar grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[1fr_17rem] md:overflow-hidden"
		>
			<!-- Main -->
			<Tabs.Root
				bind:value={tab}
				class="no-scrollbar flex min-h-0 min-w-0 flex-col gap-5 px-6 py-6 sm:px-8 md:overflow-y-auto"
			>
				<Tabs.List
					variant="line"
					class="-mx-3 h-auto max-w-full shrink-0 justify-start rounded-none bg-transparent pb-0 *:flex-none"
				>
					{#if connected}
						<Tabs.Trigger
							value="connection"
							class="cursor-pointer rounded-none px-3 text-muted-foreground"
						>
							{m.integrations_tab_connection()}
						</Tabs.Trigger>
					{/if}
					<Tabs.Trigger
						value="about"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.integrations_tab_about()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="instructions"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.integrations_tab_instructions()}
					</Tabs.Trigger>
				</Tabs.List>

				{#if connected}
					<Tabs.Content value="connection" class="mt-0">
						{#if provider && setup}
							<YooKassaConnection {provider} {setup} {timeZone} />
						{/if}
					</Tabs.Content>
				{/if}

				<Tabs.Content value="about" class="mt-0 flex flex-col gap-5">
					<p class="text-sm leading-relaxed text-foreground/80">
						{m.integrations_yookassa_about()}
					</p>
					<ul class="flex flex-col gap-3">
						{#each features as item (item.text)}
							<li class="flex gap-2.5 text-sm text-foreground/80">
								<item.icon size={18} class="mt-0.5 shrink-0 text-muted-foreground" />
								<span>{item.text}</span>
							</li>
						{/each}
					</ul>
				</Tabs.Content>

				<Tabs.Content value="instructions" class="mt-0 flex flex-col gap-5">
					<ol class="flex flex-col gap-5">
						{#each steps as step, index (step.title)}
							<li class="flex gap-4">
								<span
									class="flex size-7 shrink-0 items-center justify-center bg-foreground text-xs font-semibold text-background"
								>
									{index + 1}
								</span>
								<div class="flex min-w-0 flex-col gap-1 pt-0.5">
									<span class="text-sm font-medium">{step.title}</span>
									<span class="text-sm leading-relaxed text-muted-foreground">{step.body}</span>
								</div>
							</li>
						{/each}
					</ol>
					{#if setup?.oauthAvailable}
						<p class="border-t pt-4 text-sm text-muted-foreground">
							{m.integrations_yookassa_oauth_step_body()}
						</p>
					{/if}
				</Tabs.Content>
			</Tabs.Root>

			<!-- Side -->
			<aside
				class="no-scrollbar flex min-h-0 flex-col gap-6 border-t px-6 py-6 md:overflow-y-auto md:border-t-0 md:border-l"
			>
				{#if setupQuery.isPending || settingsQuery.isPending}
					<Skeleton class="h-10 w-full" />
				{:else if setupQuery.isError || settingsQuery.isError}
					<div class="flex flex-col gap-2">
						<span class="text-xs text-muted-foreground">{m.payments_setup_load_failed()}</span>
						<Button
							variant="outline"
							size="sm"
							onclick={() => Promise.all([setupQuery.refetch(), settingsQuery.refetch()])}
						>
							{m.payments_retry()}
						</Button>
					</div>
				{:else if connected && provider}
					<div class="flex flex-col gap-3">
						<div class="flex flex-col gap-1 border bg-muted/30 p-3">
							<span class="text-[11px] font-medium text-muted-foreground">
								{m.payments_shop_id()}
							</span>
							<span class="font-mono text-xs break-all">{provider.accountId}</span>
							<span class="mt-1 text-[11px] text-muted-foreground">
								{provider.mode === 'oauth' ? m.payments_mode_oauth() : m.payments_mode_api_key()}
							</span>
						</div>
						<Button
							variant="ghost"
							class="h-9 text-destructive hover:text-destructive"
							onclick={() => (disconnectOpen = true)}
						>
							{m.integrations_disconnect()}
						</Button>
					</div>
				{:else}
					<div class="flex flex-col gap-3">
						<Button
							class="h-10"
							disabled={!business || !currencyOk}
							onclick={() => (connectOpen = true)}
						>
							{m.integrations_connect()}
						</Button>
						{#if currency && !currencyOk}
							<p class="flex items-start gap-1.5 text-xs text-muted-foreground">
								<InfoCircle size={14} class="mt-px shrink-0" />
								<span>
									{m.payments_currency_rub_required({ currency })}
									<a
										href={resolve('/home/settings/brand/location')}
										class="font-medium text-foreground underline underline-offset-2"
									>
										{m.payments_change_currency()}
									</a>
								</span>
							</p>
						{/if}
					</div>
				{/if}

				<div class="flex flex-col gap-3">
					<span class="text-sm font-semibold">{m.integrations_help_title()}</span>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- links to YooKassa's own pages -->
					<ul class="flex flex-col gap-2.5">
						{#each helpLinks as link (link.href)}
							<li>
								<a
									href={link.href}
									target="_blank"
									rel="noopener noreferrer"
									class="group flex items-center gap-2 text-sm text-foreground/80 hover:text-foreground"
								>
									<link.icon size={16} class="shrink-0 text-muted-foreground" />
									<span class="underline-offset-2 group-hover:underline">{link.label}</span>
									<ExternalLink
										size={12}
										class="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
									/>
								</a>
							</li>
						{/each}
					</ul>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</div>
			</aside>
		</div>
	</Dialog.Content>
</Dialog.Root>

<YooKassaConnectDialog bind:open={connectOpen} oauthAvailable={setup?.oauthAvailable ?? false} />

<ConfirmDialog
	bind:open={disconnectOpen}
	title={m.payments_disconnect_title()}
	description={m.payments_disconnect_description()}
	confirmLabel={m.payments_disconnect()}
	loadingLabel={m.payments_disconnecting()}
	loading={disconnectMutation.isPending}
	onConfirm={() => businessId && disconnectMutation.mutate(businessId)}
/>
