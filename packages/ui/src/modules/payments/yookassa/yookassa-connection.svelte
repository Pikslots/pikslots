<!--
	A connected YooKassa shop: what is connected, whether it still works, and in API-key
	mode the notification URL to add in YooKassa by hand.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import AlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import Copy from '@tabler/icons-svelte/icons/copy';
	import ExternalLink from '@tabler/icons-svelte/icons/external-link';
	import { toast } from 'svelte-sonner';
	import {
		YOOKASSA_WEBHOOK_SETTINGS_URL,
		type PaymentProviderResponse,
		type PaymentProviderSetupResponse
	} from '@pikslots/shared';
	import { formatPaymentDate } from '../payment-format';

	let {
		provider,
		setup,
		timeZone
	}: {
		provider: PaymentProviderResponse;
		setup: PaymentProviderSetupResponse;
		timeZone: string;
	} = $props();

	async function copyWebhookUrl() {
		if (!setup.webhookUrl) return;
		try {
			await navigator.clipboard.writeText(setup.webhookUrl);
			toast.success(m.payments_webhook_copied());
		} catch {
			toast.error(m.payments_copy_failed());
		}
	}
</script>

<div class="flex flex-col gap-5">
	{#if provider.status !== 'connected'}
		<div
			class="flex items-start gap-2 border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
			role="alert"
		>
			<AlertTriangle size={16} class="mt-0.5 shrink-0" />
			<p>
				{provider.status === 'expired'
					? m.payments_connection_expired_hint()
					: m.payments_connection_error_hint()}
				{#if provider.lastError}
					<span class="block text-xs text-muted-foreground">{provider.lastError}</span>
				{/if}
			</p>
		</div>
	{/if}

	<dl class="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2.5 text-sm">
		<dt class="text-muted-foreground">{m.payments_connection_mode()}</dt>
		<dd>{provider.mode === 'oauth' ? m.payments_mode_oauth() : m.payments_mode_api_key()}</dd>
		<dt class="text-muted-foreground">{m.payments_shop_id()}</dt>
		<dd class="font-mono">{provider.accountId}</dd>
		{#if provider.secretHint}
			<dt class="text-muted-foreground">{m.payments_secret_key()}</dt>
			<dd class="font-mono">{provider.secretHint}</dd>
		{/if}
		{#if provider.mode === 'oauth' && provider.credentialsExpireAt}
			<dt class="text-muted-foreground">{m.payments_token_expires()}</dt>
			<dd>{formatPaymentDate(provider.credentialsExpireAt, timeZone)}</dd>
		{/if}
		<dt class="text-muted-foreground">{m.payments_connected_since()}</dt>
		<dd>{formatPaymentDate(provider.createdAt, timeZone)}</dd>
		<dt class="text-muted-foreground">{m.payments_last_webhook()}</dt>
		<dd>
			{provider.lastWebhookAt
				? formatPaymentDate(provider.lastWebhookAt, timeZone)
				: m.payments_waiting_first_webhook()}
		</dd>
	</dl>

	{#if provider.mode === 'api_key'}
		<!-- In API-key mode the notification URL is added in YooKassa by hand -->
		<div class="flex flex-col gap-3 border-t pt-5">
			<h3 class="text-sm font-semibold">{m.payments_webhook_title()}</h3>
			<ol class="flex list-decimal flex-col gap-2.5 pl-4 text-sm text-foreground/80">
				<li>
					{m.payments_webhook_step_open()}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- YooKassa's own settings page -->
					<a
						href={YOOKASSA_WEBHOOK_SETTINGS_URL}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2"
					>
						{m.payments_webhook_settings_link()}
						<ExternalLink size={12} />
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</li>
				<li class="flex flex-col gap-1.5">
					{m.payments_webhook_step_paste()}
					{#if setup.webhookUrl}
						<div class="flex items-center gap-2">
							<Input
								readonly
								value={setup.webhookUrl}
								class="h-9 font-mono text-xs"
								aria-label={m.payments_webhook_url()}
								onfocus={(e) => e.currentTarget.select()}
							/>
							<Button size="sm" variant="outline" class="h-9" onclick={copyWebhookUrl}>
								<Copy size={14} />
								{m.payments_copy()}
							</Button>
						</div>
					{/if}
				</li>
				<li class="flex flex-col gap-1.5">
					{m.payments_webhook_step_events()}
					<ul class="flex flex-wrap gap-1">
						{#each setup.webhookEvents as event (event)}
							<li>
								<code class="border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground"
									>{event}</code
								>
							</li>
						{/each}
					</ul>
				</li>
			</ol>
			{#if !provider.lastWebhookAt}
				<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<span class="size-1.5 animate-pulse rounded-full bg-amber-500"></span>
					{m.payments_waiting_first_webhook_hint()}
				</p>
			{/if}
		</div>
	{/if}
</div>
