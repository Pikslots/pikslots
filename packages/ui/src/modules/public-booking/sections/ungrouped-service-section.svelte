<script lang="ts">
	import ServiceRow from '../service-row.svelte';
	import type { PublicService } from '../types';

	let {
		services,
		currency,
		showPrices,
		showDuration,
		label,
		onSelectService
	}: {
		services: PublicService[];
		currency: string;
		showPrices: boolean;
		showDuration: boolean;
		label: string;
		onSelectService: (service: PublicService) => void;
	} = $props();
</script>

<div class="flex flex-col gap-1">
	<h2 class="text-lg font-bold">{label || 'Services'}</h2>
	<div class="flex flex-col gap-3 pt-3 pb-2">
		{#each services as service (service.id)}
			<ServiceRow
				{service}
				{currency}
				{showPrices}
				{showDuration}
				onclick={() => onSelectService(service)}
			/>
		{/each}
	</div>
</div>
