<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import DialogHeading from '$lib/components/dialog-heading.svelte';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { CalendarCog, LoaderCircle } from '@lucide/svelte';
	import type { ClassSessionWithGuestsResponse } from '@pikslots/shared';
	import ClassSessionForm, {
		type ClassSessionFormInitial,
		type ClassSessionFormValues
	} from '../components/class-session-form.svelte';
	import { businessStore } from '$stores/business.svelte';
	import LabelPicker from '../components/label-picker.svelte';
	import {
		editClassSessionMutationOptions,
		invalidateClassSessions
	} from '../../api/class-session/class.session.mutations';
	import { seatsExceededDetails } from '../../api/class-session/seats.exceeded';

	let {
		open = $bindable(false),
		session
	}: {
		open: boolean;
		session: ClassSessionWithGuestsResponse | null;
	} = $props();

	const queryClient = useQueryClient();
	const editMutation = createMutation(editClassSessionMutationOptions);

	let classForm = $state<ReturnType<typeof ClassSessionForm> | null>(null);
	let label = $state('');

	$effect(() => {
		if (open) label = session?.label ?? '';
	});

	const emailsCancellation = $derived(
		!!session &&
			session.guests.length > 0 &&
			session.label !== 'Cancelled' &&
			/^cancell?ed$/i.test(label.trim()) && // as the API reads it
			Date.parse(session.startTime) > Date.now() &&
			(businessStore.selectedBusiness?.customerNotifications?.notifyBookingCancellations ?? true)
	);

	const initial = $derived<ClassSessionFormInitial | null>(
		session
			? {
					classId: session.classId,
					title: session.title,
					colorCode: session.colorCode,
					userId: session.userId,
					startTime: session.startTime,
					cost: session.cost,
					durationInMins: session.durationInMins,
					seats: session.seats,
					guests: session.guests.map((g) => ({
						id: g.customerId,
						name: `${g.firstName} ${g.lastName}`.trim(),
						email: g.email
					})),
					notes: session.notes,
					videoLink: session.videoLink
				}
			: null
	);

	function onSubmit(values: ClassSessionFormValues) {
		if (!session) return;
		editMutation.mutate({
			classSessionId: session.id,
			input: {
				userId: values.userId,
				startTime: values.startTime,
				endTime: values.endTime,
				cost: values.cost,
				durationInMins: values.durationInMins,
				seats: values.seats,
				customerIds: values.customerIds,
				// null clears a value; the edit endpoint keeps fields that are left out
				label: label.trim() || null,
				notes: values.notes,
				videoLink: values.videoLink
			}
		});
	}

	$effect(() => {
		if (editMutation.isSuccess) {
			invalidateClassSessions(queryClient);
			toast.success(m.class_sessions_updated());
			open = false;
			editMutation.reset();
		}

		if (editMutation.isError) {
			const error = editMutation.error;
			const seats = seatsExceededDetails(error);
			if (seats) classForm?.askToRaiseSeats(seats.guests);
			else toast.error(error?.response?.data?.message ?? m.class_sessions_update_failed());
			editMutation.reset();
		}
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
		<DialogHeading
			icon={CalendarCog}
			title={m.class_sessions_edit_title()}
			description={m.class_sessions_edit_description()}
		/>

		<div class="flex flex-wrap items-center justify-end gap-3 px-5 pt-3">
			{#if emailsCancellation}
				<p class="text-xs text-muted-foreground">{m.class_sessions_cancel_emails_guests()}</p>
			{/if}
			<LabelPicker bind:value={label} />
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
			{#if session}
				<ClassSessionForm bind:this={classForm} mode="edit" {initial} {onSubmit} />
			{/if}
		</div>

		<div class="flex justify-end gap-2 border-t bg-muted/30 px-5 py-3">
			<Button
				type="button"
				variant="ghost"
				onclick={() => (open = false)}
				disabled={editMutation.isPending}
			>
				{m.common_cancel()}
			</Button>
			<Button type="button" onclick={() => classForm?.submit()} disabled={editMutation.isPending}>
				{#if editMutation.isPending}
					<LoaderCircle class="animate-spin" /> {m.common_saving()}
				{:else}
					{m.common_save()}
				{/if}
			</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
