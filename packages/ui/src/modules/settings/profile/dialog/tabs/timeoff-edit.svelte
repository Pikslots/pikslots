<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { formatInTimeZone } from '$lib/i18n/locale';
	import { Button } from '$lib/components/ui/button/index.js';
	import AddTimeoff from '../../dialogs/add-timeoff.svelte';
	import EditTimeoff from '../../dialogs/edit-timeoff.svelte';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import Pencil from '@tabler/icons-svelte/icons/pencil';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { diffInCalendarDays } from '@pikslots/datetime';
	import { recurrenceToRepeat, repeatLabel } from '../../../timeoff-repeat';
	import { authStore } from '$stores/auth.svelte';
	import type { FindTimeoffByIdResponse } from '@pikslots/shared';
	import { getTimeoffsByUserQueryOptions } from '../../../../api/timeoff/get.timeoffs.by.user.query';
	import { deleteTimeoffMutationOptions } from '../../../../api/timeoff/delete.timeoff.mutation';
	import Separator from '$lib/components/ui/separator/separator.svelte';

	const userId = authStore.getPayloadData()?.userId ?? '';
	const businessId = authStore.getPayloadData()?.businessId ?? '';

	const queryClient = useQueryClient();

	const timeoffsQuery = createQuery(() => getTimeoffsByUserQueryOptions(userId, businessId));
	const deleteMutation = createMutation(() => deleteTimeoffMutationOptions());

	let hoveredId = $state<string | null>(null);
	let dialogOpen = $state(false);
	let editDialogOpen = $state(false);
	let editingTimeoff = $state<FindTimeoffByIdResponse | null>(null);

	function openEditDialog(entry: FindTimeoffByIdResponse) {
		editingTimeoff = entry;
		editDialogOpen = true;
	}

	function toDays(startDateTime: string, endDateTime: string, allDay: boolean, timeZone: string) {
		if (allDay) {
			return diffInCalendarDays(startDateTime, endDateTime, timeZone);
		}
		const start = new Date(startDateTime);
		const end = new Date(endDateTime);
		const msPerDay = 24 * 60 * 60 * 1000;
		return Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay) + 1);
	}

	function formatDateRange(entry: {
		startDateTime: string;
		endDateTime: string;
		allDay: boolean;
		timeZone: string;
	}) {
		const startDateStr = formatInTimeZone(entry.startDateTime, entry.timeZone, DATE, 'en-GB');

		if (entry.allDay) {
			const days = diffInCalendarDays(entry.startDateTime, entry.endDateTime, entry.timeZone);
			if (days <= 1) return startDateStr;
			const endDateStr = formatInTimeZone(entry.endDateTime, entry.timeZone, DATE, 'en-GB');
			return `${startDateStr} - ${endDateStr}`;
		}

		const endDateStr = formatInTimeZone(entry.endDateTime, entry.timeZone, DATE, 'en-GB');
		const startTimeStr = formatInTimeZone(entry.startDateTime, entry.timeZone, TIME);
		const endTimeStr = formatInTimeZone(entry.endDateTime, entry.timeZone, TIME);

		return startDateStr === endDateStr
			? `${startDateStr}, ${startTimeStr} - ${endTimeStr}`
			: `${startDateStr} ${startTimeStr} - ${endDateStr} ${endTimeStr}`;
	}

	function removeTimeOff(id: string) {
		deleteMutation.mutate(id, {
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: ['timeoffs', 'user', userId, businessId] });
				toast.success(m.timeoff_removed());
			},
			onError: () => {
				toast.error(m.timeoff_remove_failed());
			}
		});
	}

	const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
	const TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
</script>

<div class="flex flex-col">
	<p class="mb-4 text-sm font-semibold text-muted-foreground">{m.timeoff_manage()}</p>
	<Separator class="mb-4" />
	<div class="pb-2">
		<Button
			variant="link"
			class="h-auto gap-1.5 p-0 text-xs font-medium"
			onclick={() => (dialogOpen = true)}
		>
			<Plus size={14} />
			{m.timeoff_add()}
		</Button>
	</div>

	<div class="flex flex-col divide-y divide-border/90">
		{#if timeoffsQuery.isLoading}
			<p class="py-3 text-xs text-muted-foreground">{m.timeoff_loading_dots()}</p>
		{:else if timeoffsQuery.isError}
			<p class="py-3 text-xs text-destructive">{m.timeoff_load_failed()}</p>
		{:else if (timeoffsQuery.data ?? []).length === 0}
			<p class="py-3 text-xs text-muted-foreground">{m.timeoff_none()}</p>
		{:else}
			{#each timeoffsQuery.data ?? [] as entry (entry.id)}
				<div
					class="flex items-center justify-between py-3"
					role="group"
					onmouseenter={() => (hoveredId = entry.id)}
					onmouseleave={() => (hoveredId = null)}
				>
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{entry.title}</span>
						<span class="text-xs text-muted-foreground">
							{formatDateRange(entry)}
							{#if entry.recurrence}
								· {repeatLabel(recurrenceToRepeat(entry.recurrence))}
							{/if}
						</span>
					</div>

					<div class="flex items-center gap-2">
						{#if hoveredId === entry.id}
							<Button variant="ghost" size="icon-sm" onclick={() => openEditDialog(entry)}>
								<Pencil size={14} />
							</Button>
							<Button
								variant="ghost"
								size="icon-sm"
								onclick={() => removeTimeOff(entry.id)}
								class="text-muted-foreground hover:text-destructive"
							>
								<Trash size={14} />
							</Button>
						{:else}
							{@const days = toDays(
								entry.startDateTime,
								entry.endDateTime,
								entry.allDay,
								entry.timeZone
							)}
							<span class="text-xs text-muted-foreground">
								{days}
								{days === 1 ? m.timeoff_day() : m.timeoff_days()}
							</span>
						{/if}
					</div>
				</div>
			{/each}
		{/if}
	</div>
</div>

<AddTimeoff bind:open={dialogOpen} {userId} {businessId} />
<EditTimeoff bind:open={editDialogOpen} timeoff={editingTimeoff} {userId} {businessId} />
