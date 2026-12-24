<!--
	Connecting a YooKassa shop: through the partner OAuth app when this install has one,
	or with the shop's shopId and a secret key.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { businessStore } from '../../core/store/business.svelte';
	import {
		connectYooKassaApiKeyMutationOptions,
		paymentProviderSetupKey,
		startYooKassaOAuthMutationOptions
	} from '../../api/payment-providers/business.payment.providers';

	let {
		open = $bindable(false),
		oauthAvailable = false
	}: { open?: boolean; oauthAvailable?: boolean } = $props();

	const businessId = $derived(businessStore.selectedBusiness?.id ?? '');
	const queryClient = useQueryClient();

	let shopId = $state('');
	let secretKey = $state('');
	// Start empty each time the dialog opens: the key is never kept in the page.
	$effect(() => {
		if (!open) return;
		shopId = '';
		secretKey = '';
	});

	const canConnect = $derived(shopId.trim().length > 0 && secretKey.trim().length > 0);

	const connectMutation = createMutation(() => ({
		...connectYooKassaApiKeyMutationOptions(),
		onSuccess: () => {
			toast.success(m.payments_connected_toast());
			open = false;
			void queryClient.invalidateQueries({ queryKey: paymentProviderSetupKey(businessId) });
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_connect_failed())
	}));

	const oauthMutation = createMutation(() => ({
		...startYooKassaOAuthMutationOptions(),
		onSuccess: ({ authorizeUrl }) => {
			window.location.href = authorizeUrl;
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_connect_failed())
	}));

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (!canConnect || !businessId || connectMutation.isPending) return;
		connectMutation.mutate({ businessId, shopId: shopId.trim(), secretKey: secretKey.trim() });
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="gap-0 p-0 sm:max-w-md">
		<form onsubmit={handleSubmit} class="flex flex-col">
			<Dialog.Header class="px-6 pt-6 pb-4">
				<Dialog.Title class="text-lg font-semibold">
					{m.integrations_yookassa_connect_title()}
				</Dialog.Title>
				<Dialog.Description class="text-sm text-muted-foreground">
					{m.payments_api_key_hint()}
				</Dialog.Description>
			</Dialog.Header>

			<div class="flex flex-col gap-5 px-6 pb-2">
				{#if oauthAvailable}
					<div class="flex flex-col gap-2">
						<Button
							type="button"
							class="h-10"
							disabled={oauthMutation.isPending || !businessId}
							onclick={() => oauthMutation.mutate(businessId)}
						>
							{oauthMutation.isPending ? m.payments_redirecting() : m.payments_connect_oauth()}
						</Button>
						<p class="text-xs text-muted-foreground">{m.payments_oauth_role_note()}</p>
					</div>
					<div class="flex items-center gap-3 text-xs text-muted-foreground">
						<span class="h-px flex-1 bg-border"></span>
						{m.payments_or_api_key()}
						<span class="h-px flex-1 bg-border"></span>
					</div>
				{/if}

				<div class="flex flex-col gap-1.5">
					<Label for="yookassa-shop-id" class="text-sm font-medium">{m.payments_shop_id()}</Label>
					<Input
						id="yookassa-shop-id"
						bind:value={shopId}
						inputmode="numeric"
						autocomplete="off"
						spellcheck={false}
						class="h-10 font-mono text-sm"
					/>
				</div>
				<div class="flex flex-col gap-1.5">
					<Label for="yookassa-secret-key" class="text-sm font-medium">
						{m.payments_secret_key()}
					</Label>
					<Input
						id="yookassa-secret-key"
						type="password"
						bind:value={secretKey}
						autocomplete="new-password"
						spellcheck={false}
						placeholder="live_… / test_…"
						class="h-10 font-mono text-sm"
					/>
				</div>
			</div>

			<Dialog.Footer class="flex-row justify-end gap-2 px-6 pt-4 pb-6">
				<Button type="button" variant="ghost" class="h-10 px-5" onclick={() => (open = false)}>
					{m.common_cancel()}
				</Button>
				<Button type="submit" class="h-10 px-6" disabled={!canConnect || connectMutation.isPending}>
					{connectMutation.isPending ? m.payments_connecting() : m.integrations_connect()}
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
