<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import AlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import { businessStore } from '../../../core/store/business.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessVisibility } from '../../../api/business/update.business.visibility.mutation';
	import type {
		BusinessUpdateVisibilityInput,
		BusinessUpdateVisibilityResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';

	const business = $derived(businessStore.selectedBusiness);

	let onlineBooking = $state(true);

	$effect(() => {
		if (business) {
			onlineBooking = business.onlineBookingEnabled;
		}
	});

	const isDirty = $derived(!!business && onlineBooking !== business.onlineBookingEnabled);

	const updateMutation = createMutation<
		BusinessUpdateVisibilityResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateVisibilityInput
	>(() => ({
		mutationFn: updateBusinessVisibility
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.prefs_visibility_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	function handleSave() {
		if (!business) return;
		updateMutation.mutate({
			id: business.id,
			appearInSearchResults: business.appearInSearchResults,
			onlineBookingEnabled: onlineBooking
		});
	}
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.settings_booking_preferences()}</h1>
		<Button size="sm" onclick={handleSave} disabled={!isDirty || updateMutation.isPending}>
			{updateMutation.isPending ? m.common_saving() : m.common_save()}
		</Button>
	</div>

	<div class="flex flex-col gap-6 px-6 py-4">
		<!-- Section heading -->
		<h2 class="text-sm font-semibold">{m.prefs_visibility_title()}</h2>

		<!-- Online booking -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-medium">{m.prefs_online_booking()}</span>
				<span class="text-xs text-muted-foreground">{m.prefs_online_booking_hint()}</span>
			</div>
			<div class="flex items-center gap-3">
				{#if business === null}
					<Skeleton class="h-5 w-9 rounded-full" />
					<Skeleton class="h-3.5 w-36 rounded" />
				{:else}
					<Switch id="online-booking" bind:checked={onlineBooking} />
					<label for="online-booking" class="text-xs">{m.prefs_accept_online_bookings()}</label>
				{/if}
			</div>
			{#if business && !onlineBooking}
				<div
					role="status"
					class="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200"
				>
					<AlertTriangle size={15} class="mt-px shrink-0" />
					<span>{m.prefs_online_booking_off_notice()}</span>
				</div>
			{/if}
		</div>
	</div>
</div>
