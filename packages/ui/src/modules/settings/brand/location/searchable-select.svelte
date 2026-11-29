<script lang="ts">
	import * as Popover from '$lib/components/ui/popover/index.js';
	import * as Command from '$lib/components/ui/command/index.js';
	import Check from '@tabler/icons-svelte/icons/check';
	import Selector from '@tabler/icons-svelte/icons/selector';

	export type SearchableOption = { value: string; label: string; hint?: string };

	// Large lists (e.g. cities) are capped so the popover stays responsive; search narrows them down.
	const MAX_RESULTS = 100;

	let {
		options,
		value,
		onSelect,
		placeholder = 'Select',
		searchPlaceholder = 'Search...',
		emptyText = 'No results found.',
		disabled = false,
		allowCustom = false
	}: {
		options: SearchableOption[];
		value: string;
		onSelect: (value: string) => void;
		placeholder?: string;
		searchPlaceholder?: string;
		emptyText?: string;
		disabled?: boolean;
		allowCustom?: boolean;
	} = $props();

	let open = $state(false);
	let search = $state('');

	const selectedLabel = $derived(options.find((o) => o.value === value)?.label ?? value);

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		const matches = query
			? options.filter(
					(o) => o.label.toLowerCase().includes(query) || o.hint?.toLowerCase().includes(query)
				)
			: options;
		return matches.slice(0, MAX_RESULTS);
	});

	const showCustom = $derived(
		allowCustom &&
			search.trim() !== '' &&
			!options.some((o) => o.label.toLowerCase() === search.trim().toLowerCase())
	);

	function select(next: string) {
		onSelect(next);
		open = false;
		search = '';
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger {disabled}>
		{#snippet child({ props })}
			<button
				{...props}
				type="button"
				class="flex h-8 w-full items-center justify-between gap-1.5 rounded-none border border-input bg-transparent py-2 pr-2 pl-2.5 text-left text-xs whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30 dark:hover:bg-input/50"
			>
				<span class="truncate {value ? '' : 'text-muted-foreground'}">
					{value ? selectedLabel : placeholder}
				</span>
				<Selector class="pointer-events-none size-4 shrink-0 opacity-50" />
			</button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="w-(--bits-popover-anchor-width) min-w-64 p-0" align="start">
		<Command.Root shouldFilter={false}>
			<Command.Input placeholder={searchPlaceholder} bind:value={search} />
			<Command.List>
				{#if filtered.length === 0 && !showCustom}
					<Command.Empty>{emptyText}</Command.Empty>
				{/if}
				<Command.Group>
					{#if showCustom}
						<Command.Item value={`custom:${search}`} onSelect={() => select(search.trim())}>
							Use "{search.trim()}"
						</Command.Item>
					{/if}
					{#each filtered as option (option.value)}
						<Command.Item value={option.value} onSelect={() => select(option.value)}>
							<Check
								size={14}
								class="mr-2 shrink-0 {option.value === value ? 'opacity-100' : 'opacity-0'}"
							/>
							<span class="truncate">{option.label}</span>
							{#if option.hint}
								<span class="ml-auto shrink-0 text-xs text-muted-foreground">{option.hint}</span>
							{/if}
						</Command.Item>
					{/each}
				</Command.Group>
			</Command.List>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
