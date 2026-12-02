<script lang="ts">
	import CircleHalf from '@tabler/icons-svelte/icons/circle-half';
	import CircleCheckFilled from '@tabler/icons-svelte/icons/circle-check-filled';
	import { Tween } from 'svelte/motion';
	import { cubicOut, elasticOut } from 'svelte/easing';
	import { scale } from 'svelte/transition';
	import type { BusinessModel } from '../../api/business/models/business-model';
	import { calculateBrandCompletion } from '$utils/brand-completion';

	let { business }: { business: BusinessModel | null } = $props();

	const percentage = $derived(calculateBrandCompletion(business).percentage);
	const isComplete = $derived(percentage === 100);

	const displayed = new Tween(0, { duration: 600, easing: cubicOut });

	$effect(() => {
		displayed.target = percentage;
	});
</script>

<div
	class="flex items-center gap-1.5 text-xs transition-colors duration-500
		{isComplete ? 'font-medium text-primary dark:text-indigo-300' : 'text-muted-foreground'}"
>
	{#if isComplete}
		<span in:scale={{ duration: 700, start: 0.3, easing: elasticOut }} class="flex">
			<CircleCheckFilled size={14} />
		</span>
	{:else}
		<span class="flex">
			<CircleHalf size={14} />
		</span>
	{/if}
	<span class="tabular-nums">{Math.round(displayed.current)}% complete</span>
</div>
