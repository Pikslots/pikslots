<script lang="ts">
	import { untrack } from 'svelte';
	import * as Accordion from '$lib/components/ui/accordion/index.js';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import ServiceRow from '../service-row.svelte';
	import type { PublicService, PublicServiceGroup } from '../types';

	let {
		serviceGroups,
		currency,
		showPrices,
		showDuration,
		label,
		accordionView = true,
		onSelectService
	}: {
		serviceGroups: PublicServiceGroup[];
		currency: string;
		label: string;
		showPrices: boolean;
		showDuration: boolean;
		accordionView?: boolean;
		onSelectService: (service: PublicService) => void;
	} = $props();

	// Intentionally captures only the initial groups — all expanded by default,
	// independent of later prop changes so user-toggled state isn't reset.
	let openGroups = $state<string[]>(untrack(() => serviceGroups.map((g) => g.id)));

	let priceSymbol = $derived(
		currency === 'PKR' ? 'Rs' : currency === 'USD' ? '$' : currency === 'RUB' ? '₽' : ''
	);
</script>

<div class="flex flex-col gap-1">
	<h2 class="text-lg font-bold">{label || 'Services'}</h2>

	{#if accordionView}
		<Accordion.Root type="multiple" bind:value={openGroups}>
			{#each serviceGroups as group (group.id)}
				<Accordion.Item value={group.id} class="border-b-0">
					<div class="flex items-center justify-between py-3">
						<span class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
							{group.name}
						</span>
						<button
							type="button"
							class="cursor-pointer text-muted-foreground hover:text-foreground"
							onclick={() =>
								(openGroups = openGroups.includes(group.id)
									? openGroups.filter((id) => id !== group.id)
									: [...openGroups, group.id])}
						>
							<ChevronDown
								size={16}
								class="transition-transform {openGroups.includes(group.id) ? 'rotate-180' : ''}"
							/>
						</button>
					</div>

					<Accordion.Content class="p-0">
						<div class="flex flex-col gap-3 pb-2">
							{#each group.services as service (service.id)}
								<ServiceRow
									{service}
									currency={priceSymbol}
									{showPrices}
									{showDuration}
									onclick={() => onSelectService(service)}
								/>
							{/each}
						</div>
					</Accordion.Content>
				</Accordion.Item>
			{/each}
		</Accordion.Root>
	{:else}
		<div class="flex flex-col gap-6">
			{#each serviceGroups as group (group.id)}
				<div class="flex flex-col gap-2">
					<span class="pt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						{group.name}
					</span>
					<div class="flex flex-col gap-3 pb-2">
						{#each group.services as service (service.id)}
							<ServiceRow
								{service}
								currency={priceSymbol}
								{showPrices}
								{showDuration}
								onclick={() => onSelectService(service)}
							/>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
