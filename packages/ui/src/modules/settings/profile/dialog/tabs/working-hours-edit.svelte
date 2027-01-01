<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { weekdayLabel, timeLabel, type WeekdayKey } from '$utils/working-hours';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { updateUserWorkingHoursMutationOptions } from '../../../../api/user/update.user.working.hours.mutation';
	import { authStore } from '$stores/auth.svelte';
	import { WEEKDAYS, halfHourTimes, fromHHmm, toHHmm } from '$utils/working-hours';
	import { toast } from 'svelte-sonner';
	import type { UserWorkingHoursResponse } from '@pikslots/shared';
	import Separator from '$lib/components/ui/separator/separator.svelte';
	import { CopyCheck } from '@lucide/svelte';

	let { userWorkingHours }: { userWorkingHours: UserWorkingHoursResponse | undefined } = $props();
	const queryClient = useQueryClient();
	const workingHoursMutation = createMutation(() => updateUserWorkingHoursMutationOptions());

	type DaySchedule = { label: string; enabled: boolean; start: string; end: string };

	let days = $state<DaySchedule[]>([]);

	$effect(() => {
		if (!userWorkingHours) return;
		days = WEEKDAYS.map((day) => ({
			label: weekdayLabel(day as WeekdayKey),
			enabled: userWorkingHours[day].enabled,
			start: fromHHmm(userWorkingHours[day].openTime),
			end: fromHHmm(userWorkingHours[day].closeTime)
		}));
	});

	const isWorkingHoursDirty = $derived.by(() => {
		if (!userWorkingHours || days.length === 0) return false;
		return WEEKDAYS.some(
			(day, i) =>
				days[i].enabled !== userWorkingHours[day].enabled ||
				days[i].start !== fromHHmm(userWorkingHours[day].openTime) ||
				days[i].end !== fromHHmm(userWorkingHours[day].closeTime)
		);
	});

	// a working day has to end after it starts, or it has no slots at all
	const invalidDays = $derived(days.map((d) => d.enabled && toHHmm(d.end) <= toHHmm(d.start)));
	const hasInvalidDay = $derived(invalidDays.some(Boolean));

	function applyToAll(index: number) {
		const source = days[index];
		days = days.map((d, i) => (i === index ? d : { ...d, start: source.start, end: source.end }));
	}

	function reset() {
		if (!userWorkingHours) return;
		days = WEEKDAYS.map((day) => ({
			label: weekdayLabel(day as WeekdayKey),
			enabled: userWorkingHours[day].enabled,
			start: fromHHmm(userWorkingHours[day].openTime),
			end: fromHHmm(userWorkingHours[day].closeTime)
		}));
	}

	async function save() {
		const userId = authStore.getPayloadData()?.userId;
		if (!userId) {
			toast.error(m.common_something_wrong_later());
			return;
		}
		try {
			await workingHoursMutation.mutateAsync({
				userId,
				...Object.fromEntries(
					WEEKDAYS.map((day, i) => [
						day,
						{
							enabled: days[i].enabled,
							openTime: toHHmm(days[i].start),
							closeTime: toHHmm(days[i].end)
						}
					])
				)
			} as Parameters<typeof workingHoursMutation.mutateAsync>[0]);

			await queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
			toast.success(m.working_hours_updated());
		} catch {
			toast.error(m.working_hours_update_failed());
		}
	}
</script>

<div class="flex flex-col">
	<h2 class="mb-1 text-sm font-semibold text-muted-foreground">{m.working_hours_manage()}</h2>
	<p class="pb-2 text-xs text-muted-foreground">
		{m.brand_hours_hint()}
	</p>
	<Separator />
	<div class="flex flex-col divide-y divide-border/90">
		{#each days as day, i (day.label)}
			<div class="flex items-center gap-4 py-2">
				<Switch bind:checked={day.enabled} />
				<span class="w-28 text-xs font-medium">{day.label}</span>

				{#if day.enabled}
					<Select.Root type="single" bind:value={day.start}>
						<Select.Trigger
							class="w-28 text-xs {invalidDays[i]
								? 'border-destructive ring-1 ring-destructive'
								: ''}"
							aria-invalid={invalidDays[i]}
						>
							{timeLabel(day.start)}
						</Select.Trigger>
						<Select.Content class="max-h-60 overflow-y-auto">
							{#each halfHourTimes as t (t)}
								<Select.Item value={t}>{timeLabel(t)}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>

					<span class="text-muted-foreground">—</span>

					<Select.Root type="single" bind:value={day.end}>
						<Select.Trigger
							class="w-28 text-xs {invalidDays[i]
								? 'border-destructive ring-1 ring-destructive'
								: ''}"
							aria-invalid={invalidDays[i]}
						>
							{timeLabel(day.end)}
						</Select.Trigger>
						<Select.Content class="max-h-60 overflow-y-auto">
							{#each halfHourTimes as t (t)}
								<Select.Item value={t}>{timeLabel(t)}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>

					{#if i === 0}
						<Button
							variant="ghost"
							size="icon-sm"
							onclick={() => applyToAll(i)}
							title={m.working_hours_apply_all()}
							class="ml-auto"
						>
							<CopyCheck size={15} />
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

	<div class="flex items-center justify-end gap-2 py-4">
		{#if hasInvalidDay}
			<p class="mr-auto text-xs text-destructive">{m.common_validation_end_after_start()}</p>
		{/if}
		<Button
			variant="ghost"
			onclick={reset}
			disabled={!isWorkingHoursDirty || workingHoursMutation.isPending}
		>
			{m.common_cancel()}
		</Button>
		<Button
			onclick={save}
			disabled={!isWorkingHoursDirty || hasInvalidDay || workingHoursMutation.isPending}
		>
			{workingHoursMutation.isPending ? m.common_saving() : m.common_save()}
		</Button>
	</div>
</div>
