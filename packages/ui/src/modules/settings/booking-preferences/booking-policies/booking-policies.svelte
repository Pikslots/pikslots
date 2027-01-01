<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { bookingPoliciesProblem, type TimeUnit } from '@pikslots/shared';
	import { businessStore } from '../../../core/store/business.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessBookingPolicies } from '../../../api/business/update.business.booking.policies.mutation';
	import type {
		BusinessUpdateBookingPoliciesInput,
		BusinessUpdateBookingPoliciesResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';

	const business = $derived(businessStore.selectedBusiness);

	// ── Booking policies ───────────────────────────────────────────
	let leadTimeValue = $state('0');
	let leadTimeUnit = $state<TimeUnit>('minutes');

	let schedulingWindowValue = $state('0');
	let schedulingWindowUnit = $state<TimeUnit>('days');

	let cancellationPolicyValue = $state('0');
	let cancellationPolicyUnit = $state<TimeUnit | 'none'>('none');

	let bookingPolicyText = $state('');
	let addPolicyToHome = $state(false);

	$effect(() => {
		if (!bookingPolicyText.trim()) {
			addPolicyToHome = false;
		}
	});

	const leadTimeUnits: { value: TimeUnit; label: string }[] = [
		{ value: 'minutes', label: m.unit_minutes() },
		{ value: 'hours', label: m.unit_hours() }
	];
	const windowUnits: { value: TimeUnit; label: string }[] = [
		{ value: 'days', label: m.unit_days() },
		{ value: 'weeks', label: m.unit_weeks() },
		{ value: 'months', label: m.unit_months() }
	];
	const cancellationUnits: { value: TimeUnit | 'none'; label: string }[] = [
		{ value: 'none', label: m.unit_any_time() },
		{ value: 'minutes', label: m.unit_minutes() },
		{ value: 'hours', label: m.unit_hours() },
		{ value: 'days', label: m.unit_days() }
	];

	$effect(() => {
		if (business) {
			const p = business.bookingPolicies;
			leadTimeValue = String(p.leadTime.value);
			leadTimeUnit = p.leadTime.unit;
			schedulingWindowValue = String(p.scheduleWindow.value);
			schedulingWindowUnit = p.scheduleWindow.unit;
			if (p.cancellationPolicy) {
				cancellationPolicyValue = String(p.cancellationPolicy.value);
				cancellationPolicyUnit = p.cancellationPolicy.unit;
			} else {
				cancellationPolicyUnit = 'none';
			}
			bookingPolicyText = p.bookingPolicyText;
			addPolicyToHome = p.showPolicyOnBookingPage;
		}
	});

	const isDirty = $derived(
		!!business &&
			(Number(leadTimeValue) !== business.bookingPolicies.leadTime.value ||
				leadTimeUnit !== business.bookingPolicies.leadTime.unit ||
				Number(schedulingWindowValue) !== business.bookingPolicies.scheduleWindow.value ||
				schedulingWindowUnit !== business.bookingPolicies.scheduleWindow.unit ||
				bookingPolicyText !== business.bookingPolicies.bookingPolicyText ||
				addPolicyToHome !== business.bookingPolicies.showPolicyOnBookingPage ||
				(cancellationPolicyUnit === 'none') !==
					(business.bookingPolicies.cancellationPolicy === null) ||
				(cancellationPolicyUnit !== 'none' &&
					business.bookingPolicies.cancellationPolicy !== null &&
					(Number(cancellationPolicyValue) !== business.bookingPolicies.cancellationPolicy.value ||
						cancellationPolicyUnit !== business.bookingPolicies.cancellationPolicy.unit)))
	);

	const leadTime = $derived({ unit: leadTimeUnit, value: Number(leadTimeValue) });
	const scheduleWindow = $derived({
		unit: schedulingWindowUnit,
		value: Number(schedulingWindowValue)
	});
	const cancellationPolicy = $derived(
		cancellationPolicyUnit === 'none'
			? null
			: { unit: cancellationPolicyUnit, value: Number(cancellationPolicyValue) }
	);
	const policiesProblem = $derived(
		bookingPoliciesProblem({ leadTime, scheduleWindow, cancellationPolicy })
	);
	const POLICIES_PROBLEM_MESSAGES = {
		not_whole_number: m.prefs_validation_not_whole_number,
		window_too_long: m.prefs_validation_window_too_long,
		lead_not_shorter: m.prefs_validation_lead_not_shorter,
		cancellation_too_long: m.prefs_validation_cancellation_too_long
	};

	const updateMutation = createMutation<
		BusinessUpdateBookingPoliciesResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateBookingPoliciesInput
	>(() => ({
		mutationFn: updateBusinessBookingPolicies
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.prefs_policies_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	function handleSave() {
		if (!business || policiesProblem) return;
		updateMutation.mutate({
			id: business.id,
			leadTime,
			scheduleWindow,
			cancellationPolicy,
			bookingPolicyText,
			showPolicyOnBookingPage: addPolicyToHome
		});
	}
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.settings_booking_preferences()}</h1>
		<Button
			size="sm"
			onclick={handleSave}
			disabled={!isDirty || !!policiesProblem || updateMutation.isPending}
		>
			{updateMutation.isPending ? m.common_saving() : m.common_save()}
		</Button>
	</div>

	<div class="flex w-full max-w-3xl flex-col gap-2 px-4 py-4 sm:px-6">
		<!-- Booking policies section -->
		<h2 class="mb-1 text-sm font-semibold">{m.prefs_policies_title()}</h2>

		<div class="flex flex-col gap-0">
			<!-- Lead time -->
			<div
				class="flex flex-col gap-3 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
			>
				<div class="flex flex-col gap-0.5">
					<span class="text-xs font-medium">{m.prefs_lead_time()}</span>
					<span class="text-xs text-muted-foreground">{m.prefs_lead_time_hint()}</span>
				</div>
				<div class="flex shrink-0 items-center gap-2">
					{#if business === null}
						<Skeleton class="h-9 w-16 rounded-md" />
						<Skeleton class="h-9 w-32 rounded-md" />
					{:else}
						<Input type="number" bind:value={leadTimeValue} class="w-16 text-xs" min="0" />
						<Select.Root type="single" bind:value={leadTimeUnit}>
							<Select.Trigger class="w-32 text-xs">
								{leadTimeUnits.find((u) => u.value === leadTimeUnit)?.label ?? leadTimeUnit}
							</Select.Trigger>
							<Select.Content>
								{#each leadTimeUnits as u (u.value)}
									<Select.Item value={u.value}>{u.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				</div>
			</div>

			<!-- Scheduling window -->
			<div
				class="flex flex-col gap-3 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
			>
				<div class="flex flex-col gap-0.5">
					<span class="text-xs font-medium">{m.prefs_window()}</span>
					<span class="text-xs text-muted-foreground">{m.prefs_window_hint()}</span>
				</div>
				<div class="flex shrink-0 items-center gap-2">
					{#if business === null}
						<Skeleton class="h-9 w-16 rounded-md" />
						<Skeleton class="h-9 w-32 rounded-md" />
					{:else}
						<Input type="number" bind:value={schedulingWindowValue} class="w-16 text-xs" min="0" />
						<Select.Root type="single" bind:value={schedulingWindowUnit}>
							<Select.Trigger class="w-32 text-xs">
								{windowUnits.find((u) => u.value === schedulingWindowUnit)?.label ??
									schedulingWindowUnit}
							</Select.Trigger>
							<Select.Content>
								{#each windowUnits as u (u.value)}
									<Select.Item value={u.value}>{u.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				</div>
			</div>

			<!-- Booking slot size (local only) -->
			<!-- <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6 py-2.5"> -->
			<!-- 	<div class="flex flex-col gap-0.5"> -->
			<!-- 		<div class="flex items-center gap-1.5"> -->
			<!-- 			<span class="text-xs font-medium">Booking slot size</span> -->
			<!-- 			<InfoCircle size={14} class="text-muted-foreground" /> -->
			<!-- 		</div> -->
			<!-- 		<span class="text-xs text-muted-foreground" -->
			<!-- 			>How often should available booking slots appear?</span -->
			<!-- 		> -->
			<!-- 	</div> -->
			<!-- 	<div class="flex shrink-0 items-center gap-2"> -->
			<!-- 		<Input type="number" bind:value={slotSizeValue} class="w-16 text-xs" min="1" /> -->
			<!-- 		<Select.Root type="single" bind:value={slotSizeUnit}> -->
			<!-- 			<Select.Trigger class="w-32 text-xs"> -->
			<!-- 				{leadTimeUnits.find((u) => u.value === slotSizeUnit)?.label ?? slotSizeUnit} -->
			<!-- 			</Select.Trigger> -->
			<!-- 			<Select.Content> -->
			<!-- 				{#each leadTimeUnits as u (u.value)} -->
			<!-- 					<Select.Item value={u.value}>{u.label}</Select.Item> -->
			<!-- 				{/each} -->
			<!-- 			</Select.Content> -->
			<!-- 		</Select.Root> -->
			<!-- 	</div> -->
			<!-- </div> -->

			<!-- Cancellation policy -->
			<div
				class="flex flex-col gap-3 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
			>
				<div class="flex flex-col gap-0.5">
					<span class="text-xs font-medium">{m.prefs_cancellation()}</span>
					<span class="text-xs text-muted-foreground">{m.prefs_cancellation_hint()}</span>
				</div>
				<div class="flex shrink-0 items-center gap-2">
					{#if business === null}
						<Skeleton class="h-9 w-16 rounded-md" />
						<Skeleton class="h-9 w-32 rounded-md" />
					{:else}
						{#if cancellationPolicyUnit !== 'none'}
							<Input
								type="number"
								bind:value={cancellationPolicyValue}
								class="w-16 text-xs"
								min="0"
							/>
						{/if}
						<Select.Root type="single" bind:value={cancellationPolicyUnit}>
							<Select.Trigger class="w-32 text-xs">
								{cancellationUnits.find((u) => u.value === cancellationPolicyUnit)?.label ??
									cancellationPolicyUnit}
							</Select.Trigger>
							<Select.Content>
								{#each cancellationUnits as u (u.value)}
									<Select.Item value={u.value}>{u.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				</div>
			</div>

			{#if policiesProblem}
				<p class="pb-2.5 text-xs text-destructive" role="alert">
					{POLICIES_PROBLEM_MESSAGES[policiesProblem]()}
				</p>
			{/if}

			<!-- Booking policy text -->
			<div class="flex flex-col gap-2.5 py-2.5">
				<div class="flex flex-col gap-0.5">
					<span class="text-xs font-medium">{m.prefs_policy()}</span>
					<span class="text-xs text-muted-foreground">
						{m.prefs_policy_hint()}
					</span>
				</div>
				{#if business === null}
					<Skeleton class="h-24 w-full rounded-md" />
				{:else}
					<textarea
						bind:value={bookingPolicyText}
						placeholder={m.prefs_policy_placeholder()}
						rows={4}
						class="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
					></textarea>
				{/if}
				<div class="flex items-start gap-3">
					{#if business === null}
						<Skeleton class="mt-0.5 h-5 w-9 rounded-full" />
					{:else}
						<Switch
							bind:checked={addPolicyToHome}
							class="mt-0.5"
							disabled={!bookingPolicyText.trim()}
						/>
					{/if}
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.prefs_policy_home()}</span>
						<span class="text-xs text-muted-foreground">{m.prefs_policy_home_hint()}</span>
					</div>
				</div>
			</div>
		</div>
	</div>
</div>
