<script lang="ts">
	import { intlLocale } from '$lib/i18n/locale';
	import { m } from '$lib/paraglide/messages';
	import { LoaderCircle, CalendarX } from '@lucide/svelte';
	import { workingHourToUTC } from '@pikslots/datetime';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { slotOptions, type Slot } from './slot-options';

	let {
		slots,
		startTime,
		endTime,
		timezone,
		loading = false,
		disabled = false,
		customTime,
		onSelect
	}: {
		slots: Slot[];
		startTime: string;
		endTime: string;
		timezone: string;
		loading?: boolean;
		disabled?: boolean;
		customTime?: { date: string; durationInMins: number }; // lets staff type a time that isn't a free slot: the day ('YYYY-MM-DD') and how long the booking lasts
		onSelect: (slot: Slot) => void;
	} = $props();

	function formatTime(iso: string): string {
		const date = new Date(iso);
		if (!iso || isNaN(date.getTime())) return '';
		return new Intl.DateTimeFormat(intlLocale(), {
			hour: 'numeric',
			minute: '2-digit',
			timeZone: timezone
		}).format(date);
	}

	// Keeps the booking's current time pickable even when it isn't a free slot (edit flow)
	const options = $derived(slotOptions(slots, { startTime, endTime }));

	let group = $state<HTMLElement>();

	// The list scrolls, so bring the chosen time into view when the slots load
	$effect(() => {
		if (!group || options.length === 0) return;
		group.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' });
	});

	// ── A time that isn't offered ──────────────────────────────────
	let customClock = $state(''); // 'HH:mm' where the business is

	function useCustomTime() {
		if (!customTime || !customClock) return;
		const start = new Date(workingHourToUTC(customTime.date, customClock, timezone));
		if (isNaN(start.getTime())) return;
		onSelect({
			startTime: start.toISOString(),
			endTime: new Date(start.getTime() + customTime.durationInMins * 60_000).toISOString()
		});
		customClock = '';
	}

	const selectedRange = $derived(
		formatTime(startTime) && formatTime(endTime)
			? `${formatTime(startTime)} – ${formatTime(endTime)}`
			: ''
	);
</script>

<div
	class="transition-opacity duration-200"
	class:pointer-events-none={disabled}
	class:opacity-40={disabled}
>
	{#if loading}
		<div class="flex items-center gap-2 border border-dashed bg-muted/30 px-3 py-3">
			<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
			<span class="text-xs text-muted-foreground">{m.bookings_slots_loading()}</span>
		</div>
	{:else if options.length === 0}
		<div
			class="flex items-center gap-2 border border-dashed px-3 py-3 {disabled
				? 'bg-muted/30'
				: 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30'}"
		>
			<CalendarX
				class="size-4 shrink-0 {disabled
					? 'text-muted-foreground'
					: 'text-amber-600 dark:text-amber-400'}"
			/>
			<span
				class="text-xs {disabled ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-300'}"
			>
				{disabled ? m.bookings_slots_choose_service() : m.bookings_slots_none()}
			</span>
		</div>
	{:else}
		<div
			bind:this={group}
			role="radiogroup"
			aria-label={m.bookings_slots_aria()}
			class="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-4"
		>
			{#each options as slot (slot.startTime)}
				{@const selected = slot.startTime === startTime}
				<button
					type="button"
					role="radio"
					aria-checked={selected}
					class="border px-2 py-2 text-xs font-medium tabular-nums transition-colors {selected
						? 'border-primary bg-primary text-primary-foreground shadow-sm'
						: 'bg-background hover:border-primary/50 hover:bg-primary/5 dark:hover:border-chart-1/50'}"
					onclick={() => onSelect(slot)}
				>
					{formatTime(slot.startTime)}
				</button>
			{/each}
		</div>
		{#if selectedRange}
			<p class="mt-2 text-xs text-muted-foreground">
				{m.bookings_slots_selected()}
				<span class="font-medium text-foreground tabular-nums">{selectedRange}</span>
			</p>
		{/if}
	{/if}

	{#if customTime && !loading && !disabled}
		<div class="mt-3 flex flex-col gap-1.5 border-t pt-3">
			<label for="booking-custom-time" class="text-xs font-medium">
				{m.bookings_slots_custom_label()}
			</label>
			<div class="flex items-center gap-2">
				<Input
					id="booking-custom-time"
					type="time"
					bind:value={customClock}
					class="w-32 text-xs tabular-nums"
				/>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={!customClock}
					onclick={useCustomTime}
				>
					{m.bookings_slots_custom_apply()}
				</Button>
			</div>
			<span class="text-xs text-muted-foreground">{m.bookings_slots_custom_hint()}</span>
		</div>
	{/if}
</div>
