<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import DialogHeading from '$lib/components/dialog-heading.svelte';
	import Share2Icon from '@lucide/svelte/icons/share-2';
	import CopyIcon from '@tabler/icons-svelte/icons/copy';
	import ArrowLeftIcon from '@tabler/icons-svelte/icons/arrow-left';
	import ExternalLinkIcon from '@tabler/icons-svelte/icons/external-link';
	import { embedSnippets } from './share-links';
	import { copyToClipboard, shareChannels } from './share-channels';

	let {
		open = $bindable(),
		view = $bindable('options'),
		businessName,
		url,
		onlineBookingEnabled
	}: {
		open: boolean;
		view?: 'options' | 'embed'; // the opener picks the view; Back returns to the options
		businessName: string;
		url: string;
		onlineBookingEnabled: boolean;
	} = $props();

	const channels = $derived(shareChannels(businessName, url, () => (view = 'embed')));
	const snippets = $derived(embedSnippets(url, businessName));
	const snippetTabs = $derived([
		{ value: 'link', code: snippets.link, hint: m.share_booking_page_embed_link_hint() },
		{ value: 'iframe', code: snippets.iframe, hint: m.share_booking_page_embed_iframe_hint() }
	]);
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="gap-0 p-0 sm:max-w-md">
		<DialogHeading icon={Share2Icon} title={m.share_booking_page_title()} />

		<div class="flex flex-col gap-1 border-b px-5 py-4">
			<span class="truncate text-sm font-medium">{businessName}</span>
			<div class="flex items-center gap-2">
				<code class="min-w-0 border bg-muted/60 px-2 py-1 font-mono text-xs break-all">{url}</code>
				<Button
					variant="ghost"
					size="icon-sm"
					href={url}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={m.share_booking_page_open_page()}
					title={m.share_booking_page_open_page()}
				>
					<ExternalLinkIcon />
				</Button>
			</div>
			{#if !onlineBookingEnabled}
				<p class="pt-1 text-xs text-muted-foreground">{m.share_booking_page_booking_disabled()}</p>
			{/if}
		</div>

		{#if view === 'options'}
			<div class="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-2">
				{#each channels as channel (channel.id)}
					<Button variant="outline" class="justify-start" onclick={channel.run}>
						<channel.icon class={channel.color} />
						{channel.label}
					</Button>
				{/each}
			</div>
		{:else}
			<div class="flex flex-col gap-3 px-5 py-4">
				<Button variant="ghost" size="sm" class="w-fit" onclick={() => (view = 'options')}>
					<ArrowLeftIcon />
					{m.share_booking_page_back()}
				</Button>
				<p class="text-xs text-muted-foreground">{m.share_booking_page_embed_description()}</p>
				<Tabs.Root value="link">
					<Tabs.List>
						<Tabs.Trigger value="link">{m.share_booking_page_embed_link_tab()}</Tabs.Trigger>
						<Tabs.Trigger value="iframe">{m.share_booking_page_embed_iframe_tab()}</Tabs.Trigger>
					</Tabs.List>
					{#each snippetTabs as snippet (snippet.value)}
						<Tabs.Content value={snippet.value} class="flex flex-col gap-2 pt-2">
							<p class="text-xs text-muted-foreground">{snippet.hint}</p>
							<Textarea
								readonly
								rows={5}
								value={snippet.code}
								class="font-mono text-xs"
								aria-label={m.share_booking_page_embed_code()}
								onfocus={(event) => event.currentTarget.select()}
							/>
							<Button
								size="sm"
								class="self-end"
								onclick={() => copyToClipboard(snippet.code, m.share_booking_page_snippet_copied())}
							>
								<CopyIcon />
								{m.share_booking_page_copy_code()}
							</Button>
						</Tabs.Content>
					{/each}
				</Tabs.Root>
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>
