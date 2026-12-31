<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Check, ChevronDown, CircleDashed } from '@lucide/svelte';
	import { BOOKING_STATUSES, type BookingStatus } from '@pikslots/shared';
	import { BOOKING_STATUS_COLORS, bookingStatusAllowedAt, bookingStatusText } from './statuses';

	let {
		value = $bindable(''),
		invalid = false,
		start = null
	}: {
		value: BookingStatus | '';
		invalid?: boolean;
		start?: Date | null; // the booking's start as picked in the form. Completed and No Show are only offered once it has passed
	} = $props();
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		aria-label={m.booking_status_choose()}
		class="flex h-7 cursor-pointer items-center gap-1.5 border px-2 text-xs transition-colors hover:bg-muted {invalid
			? 'border-destructive text-destructive'
			: value
				? 'text-foreground'
				: 'border-dashed text-muted-foreground'}"
	>
		{#if value}
			<span class="size-2 rounded-full" style="background-color: {BOOKING_STATUS_COLORS[value]}"
			></span>
			<span class="max-w-28 truncate">{bookingStatusText(value)}</span>
		{:else}
			<CircleDashed class="size-3" />
			<span>{m.booking_status_choose()}</span>
		{/if}
		<ChevronDown class="size-3 opacity-60" />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="z-50 w-52">
		{#each BOOKING_STATUSES as status (status)}
			{@const allowed = bookingStatusAllowedAt(status, start)}
			<DropdownMenu.Item
				disabled={!allowed}
				onclick={() => (value = status)}
				class="cursor-pointer gap-2 text-xs"
			>
				<span class="size-2 rounded-full" style="background-color: {BOOKING_STATUS_COLORS[status]}"
				></span>
				<span class="flex flex-col">
					<span>{bookingStatusText(status)}</span>
					{#if !allowed}
						<span class="text-[11px] text-muted-foreground">{m.booking_status_after_start()}</span>
					{/if}
				</span>
				{#if value === status}
					<Check class="ml-auto size-3.5 text-muted-foreground" />
				{/if}
			</DropdownMenu.Item>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>
