<script lang="ts">
	import Briefcase from '@tabler/icons-svelte/icons/briefcase';
	import { formatDuration, formatCost } from './utils/format';
	import type { PublicService } from './types';

	let {
		service,
		currency,
		showPrices,
		showDuration,
		onclick
	}: {
		service: PublicService;
		currency: string;
		showPrices: boolean;
		showDuration: boolean;
		onclick: () => void;
	} = $props();
</script>

<button
	type="button"
	{onclick}
	class="group flex cursor-pointer items-center gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/40"
>
	<div
		class="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted"
	>
		{#if service.serviceAvatar}
			<img src={service.serviceAvatar} alt={service.title} class="size-full object-cover" />
		{:else}
			<Briefcase size={18} class="text-muted-foreground" />
		{/if}
	</div>
	<div class="flex min-w-0 flex-col gap-0.5">
		<span class="truncate text-sm font-semibold">{service.title}</span>
		<span class="text-xs text-muted-foreground">
			{#if showDuration}{formatDuration(service.durationInMins)}{/if}
			{#if showDuration && showPrices}&nbsp;·&nbsp;{/if}
			{#if showPrices}{formatCost(service.cost / 100, currency)}{/if}
		</span>
	</div>
	<span
		class="ml-auto shrink-0 rounded-(--brand-radius) bg-(--brand) px-5 py-2 text-xs font-semibold text-(--brand-foreground) transition-opacity group-hover:opacity-90"
	>
		Book
	</span>
</button>
