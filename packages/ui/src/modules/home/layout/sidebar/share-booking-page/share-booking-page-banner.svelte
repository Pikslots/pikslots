<!--
	Sidebar footer card that opens the dialog for sharing the public Booking Page.
	A light indigo tint sets it apart from the navigation.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import ShareIcon from '@tabler/icons-svelte/icons/share';
	import { Button } from '$lib/components/ui/button/index.js';
	import { businessStore } from '$stores/business.svelte';
	import { bookingPageUrl } from '$utils/tenant-host';
	import ShareBookingPageDialog from './share-booking-page-dialog.svelte';

	let dialogOpen = $state(false);
	let dialogView = $state<'options' | 'embed'>('options');

	const business = $derived(businessStore.selectedBusiness);
	const url = $derived(business?.slug ? bookingPageUrl(business.slug) : null);

	function openDialog() {
		if (!url) return;
		dialogView = 'options';
		dialogOpen = true;
	}
</script>

<!-- Collapsed to icons: just the share icon -->
<Sidebar.Menu class="hidden group-data-[collapsible=icon]:flex">
	<Sidebar.MenuItem>
		<Sidebar.MenuButton
			tooltipContent={url ? m.share_booking_page_title() : m.share_booking_page_no_slug()}
			aria-disabled={!url}
			onclick={openDialog}
		>
			<ShareIcon />
			<span>{m.share_booking_page_title()}</span>
		</Sidebar.MenuButton>
	</Sidebar.MenuItem>
</Sidebar.Menu>

<section
	aria-label={m.share_booking_page_title()}
	class="flex flex-col gap-3 border border-indigo-200 bg-indigo-50 p-3 group-data-[collapsible=icon]:hidden dark:border-indigo-400/30 dark:bg-indigo-500/15"
>
	<div class="flex items-start gap-2.5">
		<span
			class="flex size-8 shrink-0 items-center justify-center bg-primary/10 text-primary dark:bg-primary/30 dark:text-chart-1"
		>
			<ShareIcon size={16} />
		</span>
		<div class="min-w-0">
			<h2 class="text-xs font-semibold">{m.share_booking_page_title()}</h2>
			<p class="mt-0.5 text-[11px] leading-snug text-muted-foreground">
				{url ? m.share_booking_page_banner_body() : m.share_booking_page_no_slug()}
			</p>
		</div>
	</div>

	<Button
		variant="outline"
		size="sm"
		class="w-full bg-background dark:bg-background/40"
		disabled={!url}
		onclick={openDialog}
	>
		<ShareIcon />
		{m.share_booking_page_share()}
	</Button>
</section>

{#if business && url}
	<ShareBookingPageDialog
		bind:open={dialogOpen}
		bind:view={dialogView}
		businessName={business.name}
		{url}
		onlineBookingEnabled={business.onlineBookingEnabled}
	/>
{/if}
