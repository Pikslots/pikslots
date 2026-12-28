<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { getTimezones, timezoneLabel } from '$lib/timezone';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Clock } from '@lucide/svelte';

	let { value = $bindable(''), id }: { value: string; id?: string } = $props();

	const timezones = getTimezones();

	let open = $state(false);
	let search = $state('');
	let searchInput = $state<HTMLInputElement | null>(null);

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return timezones;
		return timezones.filter(
			(tz) => tz.toLowerCase().includes(query) || timezoneLabel(tz).toLowerCase().includes(query)
		);
	});

	$effect(() => {
		if (!open) {
			search = '';
			return;
		}
		setTimeout(() => searchInput?.focus(), 1);
	});
</script>

<Select.Root type="single" bind:value bind:open>
	<Select.Trigger {id} class="w-full">
		<span class="flex min-w-0 items-center gap-2">
			<Clock class="size-4 shrink-0 text-muted-foreground" />
			{#if value}
				<span class="truncate">{timezoneLabel(value)}</span>
			{:else}
				<span class="text-muted-foreground">{m.timezone_placeholder()}</span>
			{/if}
		</span>
	</Select.Trigger>
	<Select.Content class="max-h-60 overflow-y-auto">
		<div class="sticky top-0 z-10 border-b border-border bg-popover p-1.5">
			<Input
				bind:ref={searchInput}
				type="text"
				placeholder={m.timezone_search()}
				bind:value={search}
				class="h-7"
				onkeydown={(e) => {
					if (e.key === 'Escape') return;
					e.stopPropagation();
					if (e.key === 'Enter') {
						e.preventDefault();
						if (filtered.length) value = filtered[0];
						open = false;
					}
				}}
			/>
		</div>
		<Select.Group>
			<Select.GroupHeading>{m.timezone_all()}</Select.GroupHeading>
			{#if filtered.length}
				{#each filtered as tz (tz)}
					<Select.Item value={tz}>{timezoneLabel(tz)}</Select.Item>
				{/each}
			{:else}
				<div class="px-3 py-2 text-xs text-muted-foreground">{m.timezone_none()}</div>
			{/if}
		</Select.Group>
	</Select.Content>
</Select.Root>
