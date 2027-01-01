<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import Copy from '@tabler/icons-svelte/icons/copy';
	import type { WeekDay, BusinessHours } from '@pikslots/shared';
	import { businessStore } from '../../../core/store/business.svelte';
	import BookingPagePreview from '../preview/booking-page-preview.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessHours } from '../../../api/business/update.business.hours.mutation';
	import type {
		BusinessUpdateHoursInput,
		BusinessUpdateHoursResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';
	import {
		DAYS,
		weekdayLabel,
		halfHourTimes,
		fromHHmm,
		toHHmm,
		timeLabel
	} from '$utils/working-hours';

	const business = $derived(businessStore.selectedBusiness);

	const times = halfHourTimes;

	type DayState = { enabled: boolean; start: string; end: string };

	function hoursToState(hours: BusinessHours): Record<WeekDay, DayState> {
		return Object.fromEntries(
			DAYS.map(({ key }) => [
				key,
				{
					enabled: hours[key].enabled,
					start: fromHHmm(hours[key].openTime),
					end: fromHHmm(hours[key].closeTime)
				}
			])
		) as Record<WeekDay, DayState>;
	}

	let days = $state<Record<WeekDay, DayState>>({
		monday: { enabled: true, start: '9:00 AM', end: '5:00 PM' },
		tuesday: { enabled: true, start: '9:00 AM', end: '5:00 PM' },
		wednesday: { enabled: true, start: '9:00 AM', end: '5:00 PM' },
		thursday: { enabled: true, start: '9:00 AM', end: '5:00 PM' },
		friday: { enabled: true, start: '9:00 AM', end: '5:00 PM' },
		saturday: { enabled: false, start: '9:00 AM', end: '5:00 PM' },
		sunday: { enabled: false, start: '9:00 AM', end: '5:00 PM' }
	});

	$effect(() => {
		if (business) {
			days = hoursToState(business.businessHours);
		}
	});

	const isDirty = $derived(
		!!business &&
			DAYS.some(({ key }) => {
				const stored = business.businessHours[key];
				const local = days[key];
				return (
					local.enabled !== stored.enabled ||
					toHHmm(local.start) !== stored.openTime ||
					toHHmm(local.end) !== stored.closeTime
				);
			})
	);

	// an open day has to close after it opens, or nobody can book it
	const invalidDays = $derived(
		new Set(
			DAYS.filter(
				({ key }) => days[key].enabled && toHHmm(days[key].end) <= toHHmm(days[key].start)
			).map(({ key }) => key)
		)
	);

	const updateMutation = createMutation<
		BusinessUpdateHoursResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateHoursInput
	>(() => ({
		mutationFn: updateBusinessHours
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.brand_hours_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	function handleSave() {
		if (!business) return;
		const businessHours = Object.fromEntries(
			DAYS.map(({ key }) => [
				key,
				{
					enabled: days[key].enabled,
					openTime: toHHmm(days[key].start),
					closeTime: toHHmm(days[key].end)
				}
			])
		) as BusinessHours;
		updateMutation.mutate({ id: business.id, businessHours: businessHours });
	}

	function handleCancel() {
		if (!business) {
			return;
		}
		days = hoursToState(business.businessHours);
	}

	const previewWeekHours = $derived(
		DAYS.map(({ key }) => ({
			key,
			label: weekdayLabel(key),
			enabled: days[key].enabled,
			open: days[key].start,
			close: days[key].end
		}))
	);

	function copyToAll(key: WeekDay) {
		const source = days[key];
		days = Object.fromEntries(
			DAYS.map(({ key: k }) => [
				k,
				k === key ? days[k] : { ...days[k], start: source.start, end: source.end }
			])
		) as Record<WeekDay, DayState>;
	}
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.prefs_show_hours()}</h1>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				onclick={handleCancel}
				disabled={!isDirty || updateMutation.isPending}
			>
				{m.common_cancel()}
			</Button>
			<Button
				size="sm"
				onclick={handleSave}
				disabled={!isDirty || invalidDays.size > 0 || updateMutation.isPending}
			>
				{updateMutation.isPending ? m.common_saving() : m.common_save()}
			</Button>
		</div>
	</div>

	<!-- Two column layout: the hours rows are fixed-width, so side by side only on 2xl -->
	<div class="grid flex-1 grid-cols-1 gap-6 px-4 py-6 lg:px-6 2xl:grid-cols-2">
		<!-- Working hours content -->
		<div class="flex flex-col">
			<p class="pt-4 pb-2 text-xs text-muted-foreground">
				{m.brand_hours_hint()}
			</p>

			<!-- Days list -->
			<div class="flex w-full max-w-3xl flex-col divide-y divide-border/90">
				{#each DAYS as { key, label }, i (key)}
					<div class="flex items-center gap-4 py-2">
						<!-- Toggle -->
						<Switch bind:checked={days[key].enabled} />

						<!-- Day label -->
						<span class="w-28 text-xs font-medium">{label}</span>

						{#if days[key].enabled}
							<!-- Start time -->
							<Select.Root type="single" bind:value={days[key].start}>
								<Select.Trigger
									class="w-28 text-xs {invalidDays.has(key)
										? 'border-destructive ring-1 ring-destructive'
										: ''}"
									aria-invalid={invalidDays.has(key)}
								>
									{timeLabel(days[key].start)}
								</Select.Trigger>
								<Select.Content class="max-h-60 overflow-y-auto">
									{#each times as t (t)}
										<Select.Item value={t}>{timeLabel(t)}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>

							<span class="text-muted-foreground">—</span>

							<!-- End time -->
							<Select.Root type="single" bind:value={days[key].end}>
								<Select.Trigger
									class="w-28 text-xs {invalidDays.has(key)
										? 'border-destructive ring-1 ring-destructive'
										: ''}"
									aria-invalid={invalidDays.has(key)}
								>
									{timeLabel(days[key].end)}
								</Select.Trigger>
								<Select.Content class="max-h-60 overflow-y-auto">
									{#each times as t (t)}
										<Select.Item value={t}>{timeLabel(t)}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>

							<!-- Copy to all (first day only) -->
							{#if i === 0}
								<Button
									variant="ghost"
									size="icon-sm"
									onclick={() => copyToAll(key)}
									title={m.brand_hours_copy()}
									class="ml-auto"
								>
									<Copy size={15} />
								</Button>
							{/if}
						{:else}
							<span class="ml-auto rounded-md bg-muted px-3 py-1 text-xs text-muted-foreground">
								{m.brand_day_off()}
							</span>
						{/if}
					</div>
				{/each}
			</div>
			{#if invalidDays.size > 0}
				<p class="pt-2 text-xs text-destructive">{m.common_validation_end_after_start()}</p>
			{/if}
		</div>

		<!-- Right: Preview -->
		<BookingPagePreview {business} draft={{ weekHours: previewWeekHours }} />
	</div>
</div>
