<script lang="ts">
	import Phone from '@tabler/icons-svelte/icons/phone';
	import Mail from '@tabler/icons-svelte/icons/mail';
	import CalendarShare from '@tabler/icons-svelte/icons/calendar-share';
	import Copy from '@tabler/icons-svelte/icons/copy';
	import Lock from '@tabler/icons-svelte/icons/lock';
	import type { UserSummary } from '@pikslots/shared';
	import { Button } from '$lib/components/ui/button/index.js';
	import { businessStore } from '$stores/business.svelte';
	import { teamMemberBookingPageUrl } from '$utils/tenant-host';
	import { toast } from 'svelte-sonner';

	let { user }: { user: UserSummary } = $props();

	// opens the public booking flow with this member preselected
	const bookingPageUrl = $derived(
		businessStore.selectedBusiness?.slug
			? teamMemberBookingPageUrl(businessStore.selectedBusiness.slug, user.username)
			: null
	);

	async function copyBookingPageUrl() {
		if (!bookingPageUrl) return;
		try {
			await navigator.clipboard.writeText(bookingPageUrl);
			toast.success('Booking page link copied');
		} catch {
			toast.error('Failed to copy link');
		}
	}
</script>

<div class="flex flex-col px-6">
	<div class="flex items-center gap-3 pt-4 pb-2">
		<Mail size={16} class="shrink-0 text-muted-foreground" />
		<span class="text-xs">{user.email}</span>
	</div>

	{#if user.phone}
		<div class="flex items-center gap-3 py-2">
			<Phone size={16} class="shrink-0 text-muted-foreground" />
			<span class="text-xs">{user.phone}</span>
		</div>
	{/if}

	{#if bookingPageUrl}
		<div class="flex min-w-0 items-center gap-3 py-2">
			<CalendarShare size={16} class="shrink-0 text-muted-foreground" />
			<a
				href={bookingPageUrl}
				target="_blank"
				rel="noopener noreferrer external"
				class="truncate text-xs underline underline-offset-2"
			>
				{bookingPageUrl.replace(/^https?:\/\//, '')}
			</a>
			<Button
				variant="ghost"
				size="icon-xs"
				class="-ml-2 shrink-0 cursor-pointer text-muted-foreground"
				aria-label="Copy booking page link"
				onclick={copyBookingPageUrl}
			>
				<Copy />
			</Button>
		</div>
	{/if}

	<div class="flex items-center gap-3 py-2">
		<Lock size={16} class="shrink-0 text-muted-foreground" />
		<span class="text-xs text-muted-foreground">{user.role}</span>
	</div>

	<div class="flex items-center gap-3 py-2">
		<span
			class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium
			{user.status === 'active'
				? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
				: user.status === 'invited'
					? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
					: user.status === 'suspended'
						? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
						: 'bg-muted text-muted-foreground'}"
		>
			{user.status}
		</span>
	</div>
</div>
