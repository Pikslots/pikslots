<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import type { Snippet } from 'svelte';

	let {
		name,
		description,
		connected = false,
		attention = false,
		logo,
		onclick
	}: {
		name: string;
		description: string;
		connected?: boolean;
		/** Connected, but it stopped working: shown instead of Connected. */
		attention?: boolean;
		logo: Snippet;
		onclick: () => void;
	} = $props();
</script>

<button
	type="button"
	{onclick}
	class="group flex h-full flex-col gap-4 border bg-card p-5 text-left transition-all hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
>
	<div class="flex items-start justify-between gap-3">
		<div
			class="flex size-11 items-center justify-center border bg-background shadow-xs transition-transform group-hover:scale-105"
		>
			{@render logo()}
		</div>
		{#if attention}
			<span
				class="inline-flex items-center gap-1 bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive"
			>
				<span class="size-1.5 rounded-full bg-destructive"></span>
				{m.integrations_status_attention()}
			</span>
		{:else if connected}
			<span
				class="inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
			>
				<span class="size-1.5 rounded-full bg-emerald-500"></span>
				{m.integrations_connected()}
			</span>
		{/if}
	</div>
	<div class="flex flex-col gap-1">
		<span class="text-sm font-semibold">{name}</span>
		<span class="text-sm leading-relaxed text-muted-foreground">{description}</span>
	</div>
</button>
