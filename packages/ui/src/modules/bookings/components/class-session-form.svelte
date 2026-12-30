<script lang="ts" module>
	import type { Guest } from './guest-picker.svelte';

	/** Values the form starts with: a class session being edited or duplicated. */
	export type ClassSessionFormInitial = {
		classId: string | null;
		title: string;
		colorCode: string;
		userId: string;
		startTime: string; // ISO 8601 UTC
		cost: number; // cents
		durationInMins: number;
		seats: number;
		guests: Guest[];
		notes: string | null;
		videoLink: string | null;
	};

	export type ClassSessionFormValues = {
		classId: string;
		userId: string;
		startTime: string; // ISO 8601 UTC
		endTime: string; // ISO 8601 UTC
		cost: number; // cents
		durationInMins: number;
		seats: number;
		customerIds: string[];
		notes: string | null;
		videoLink: string | null;
	};
</script>

<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { intlLocale } from '$lib/i18n/locale';
	import * as Select from '$lib/components/ui/select/index.js';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import { createQuery } from '@tanstack/svelte-query';
	import {
		CalendarDays,
		ChevronDown,
		Clock,
		MessageSquare,
		UserRound,
		UsersRound,
		Video
	} from '@lucide/svelte';
	import { getLocalTimeZone, parseDate, today, type DateValue } from '@internationalized/date';
	import { formatIsoInTimezone, workingHourToUTC } from '@pikslots/datetime';
	import { untrack } from 'svelte';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import { formatCost, formatDuration } from '$utils/format-time-duration';
	import { getClassesByBusinessQueryOptions } from '../../api/class/get.classes.by.business.query';
	import { getUsersInsideBusinessQueryOptions } from '../../api/user/get.users.inside.business.query';
	import GuestPicker from './guest-picker.svelte';

	let {
		mode,
		initial,
		initialDate,
		onSubmit
	}: {
		mode: 'create' | 'edit';
		/** Prefills every field (edit, or duplicate on create). */
		initial?: ClassSessionFormInitial | null;
		/** Day clicked on the calendar, for a new session. */
		initialDate?: DateValue;
		onSubmit: (values: ClassSessionFormValues) => void;
	} = $props();

	const jwtPayload = $derived(authStore.getPayloadData());
	const businessId = $derived(businessStore.selectedBusiness?.id || '');
	const currency = $derived(businessStore.selectedBusiness?.locationDetails.currency || '$');
	const businessTimezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone || getLocalTimeZone()
	);
	// Standard users can only run their own sessions
	const isStandard = $derived(jwtPayload?.role === 'Standard');

	// ── Data ────────────────────────────────────────────────────────────────────

	const classesQuery = createQuery(() => getClassesByBusinessQueryOptions(businessId));
	const classes = $derived(classesQuery.data ?? []);

	const usersQuery = createQuery(() =>
		getUsersInsideBusinessQueryOptions(businessId, !!businessId)
	);
	const providers = $derived(
		(usersQuery.data ?? []).filter((u) => !isStandard || u.id === jwtPayload?.userId)
	);

	// ── Fields ──────────────────────────────────────────────────────────────────

	let classId = $state('');
	let userId = $state('');
	let date = $state<DateValue>(today(getLocalTimeZone()));
	let dateOpen = $state(false);
	let time = $state('09:00');
	let cost = $state('');
	let duration = $state('');
	let seats = $state('');
	let guests = $state<Guest[]>([]);
	let notes = $state('');
	let videoLink = $state('');
	let errors = $state<
		Partial<Record<'classId' | 'userId' | 'time' | 'duration' | 'seats' | 'videoLink', string>>
	>({});

	const selectedClass = $derived(classes.find((c) => c.id === classId));
	const seatCount = $derived(Math.max(0, parseInt(seats, 10) || 0));
	const durationMins = $derived(parseInt(duration, 10) || 0);

	// A past start is allowed (a session that already happened can be logged), so this only warns.
	// An existing session left at its own time is not flagged.
	const startsInPast = $derived.by(() => {
		if (!/^\d{2}:\d{2}$/.test(time)) return false;
		const start = new Date(workingHourToUTC(date.toString(), time, businessTimezone)).getTime();
		if (Number.isNaN(start) || start >= Date.now()) return false;
		return !initial || new Date(initial.startTime).getTime() !== start;
	});

	// Prefill from the session being edited / duplicated, once per session.
	$effect(() => {
		const source = initial;
		untrack(() => {
			if (!source) return;
			classId = source.classId ?? '';
			userId = source.userId;
			date = parseDate(formatIsoInTimezone(source.startTime, businessTimezone, 'yyyy-MM-dd'));
			time = formatIsoInTimezone(source.startTime, businessTimezone, 'HH:mm');
			cost = (source.cost / 100).toFixed(2);
			duration = String(source.durationInMins);
			seats = String(source.seats);
			guests = [...source.guests];
			notes = source.notes ?? '';
			videoLink = source.videoLink ?? '';
		});
	});

	$effect(() => {
		if (initialDate && !initial) date = initialDate;
	});

	// New sessions default to the caller as provider
	$effect(() => {
		if (!userId && jwtPayload?.userId) userId = jwtPayload.userId;
	});

	// Picking a class on a new session copies its cost, duration and seats
	$effect(() => {
		const cls = selectedClass;
		untrack(() => {
			if (mode !== 'create' || !cls) return;
			if (initial && initial.classId === cls.id) return;
			cost = (cls.cost / 100).toFixed(2);
			duration = String(cls.durationInMins);
			seats = String(cls.seats);
			errors.classId = undefined;
		});
	});

	// ── Seats dialog ────────────────────────────────────────────────────────────

	let seatsDialogOpen = $state(false);
	let seatsDialogTarget = $state(0);

	/** Asks whether to raise this session's seats to fit `guestCount`. Also used after a 409. */
	export function askToRaiseSeats(guestCount: number) {
		seatsDialogTarget = guestCount;
		seatsDialogOpen = true;
	}

	function confirmRaiseSeats() {
		seats = String(seatsDialogTarget);
		seatsDialogOpen = false;
		submit();
	}

	// ── Submit ──────────────────────────────────────────────────────────────────

	function validate(): boolean {
		const next: typeof errors = {};
		if (!classId) next.classId = m.class_sessions_validation_class();
		if (!userId) next.userId = m.class_sessions_validation_provider();
		if (!/^\d{2}:\d{2}$/.test(time)) next.time = m.class_sessions_validation_time();
		if (durationMins < 1) next.duration = m.services_validation_duration();
		if (seatCount < 1) next.seats = m.services_validation_seats();
		if (videoLink.trim() && !/^https?:\/\/\S+$/i.test(videoLink.trim()))
			next.videoLink = m.class_sessions_validation_video_link();
		errors = next;
		return Object.keys(next).length === 0;
	}

	export function submit() {
		if (!validate()) return;
		if (guests.length > seatCount) {
			askToRaiseSeats(guests.length);
			return;
		}

		const startTime = new Date(workingHourToUTC(date.toString(), time, businessTimezone));
		const endTime = new Date(startTime.getTime() + durationMins * 60_000);

		onSubmit({
			classId,
			userId,
			startTime: startTime.toISOString(),
			endTime: endTime.toISOString(),
			cost: cost === '' ? 0 : Math.round(parseFloat(cost) * 100),
			durationInMins: durationMins,
			seats: seatCount,
			customerIds: guests.map((g) => g.id),
			notes: notes.trim() || null,
			videoLink: videoLink.trim() || null
		});
	}

	function formatDate(value: DateValue) {
		return value.toDate(getLocalTimeZone()).toLocaleDateString(intlLocale('en-GB'), {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}

	const providerName = (id: string) => {
		const user = providers.find((u) => u.id === id);
		return user ? `${user.name.firstName} ${user.name.lastName}` : '';
	};
</script>

<FieldGroup class="gap-5">
	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<span
				class="inline-block size-3 shrink-0 rounded-full"
				style="background-color: {selectedClass?.colorCode ??
					initial?.colorCode ??
					'var(--muted-foreground)'}"
			></span>
			{m.services_class()} <span class="text-destructive">*</span>
		</FieldLabel>
		{#if mode === 'edit'}
			<!-- The class can't be changed on an existing session -->
			<Input value={initial?.title ?? ''} disabled />
		{:else}
			<Select.Root type="single" bind:value={classId}>
				<Select.Trigger
					class="w-full"
					disabled={classes.length === 0}
					aria-invalid={errors.classId ? true : undefined}
				>
					{selectedClass?.title ?? m.class_sessions_select_class()}
				</Select.Trigger>
				<Select.Content>
					{#if classes.length === 0}
						<Select.Item disabled value="none">{m.class_sessions_no_classes()}</Select.Item>
					{:else}
						{#each classes as cls (cls.id)}
							<Select.Item value={cls.id}>
								<span
									class="size-2.5 shrink-0 rounded-full"
									style="background-color: {cls.colorCode}"
								></span>
								<span class="flex-1 truncate">{cls.title}</span>
								<span class="text-muted-foreground">
									{m.class_sessions_class_summary({
										seats: cls.seats,
										duration: formatDuration(cls.durationInMins),
										cost: formatCost(cls.cost / 100, currency)
									})}
								</span>
							</Select.Item>
						{/each}
					{/if}
				</Select.Content>
			</Select.Root>
		{/if}
		<FieldError errors={errors.classId ? [{ message: errors.classId }] : undefined} />
	</Field>

	{#if classId || mode === 'edit'}
		<div class="grid grid-cols-3 gap-3">
			<Field>
				<FieldLabel>{m.bookings_price()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon>
						<InputGroup.Text>{currency}</InputGroup.Text>
					</InputGroup.Addon>
					<InputGroup.Input type="number" step="0.01" min="0" bind:value={cost} />
				</InputGroup.Root>
			</Field>
			<Field>
				<FieldLabel>{m.class_sessions_duration_mins()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><Clock /></InputGroup.Addon>
					<InputGroup.Input
						type="number"
						step="1"
						min="1"
						bind:value={duration}
						aria-invalid={errors.duration ? true : undefined}
					/>
				</InputGroup.Root>
				<FieldError errors={errors.duration ? [{ message: errors.duration }] : undefined} />
			</Field>
			<Field>
				<FieldLabel>{m.services_seats()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><UsersRound /></InputGroup.Addon>
					<InputGroup.Input
						type="number"
						step="1"
						min="1"
						bind:value={seats}
						aria-invalid={errors.seats ? true : undefined}
					/>
				</InputGroup.Root>
				<FieldError errors={errors.seats ? [{ message: errors.seats }] : undefined} />
			</Field>
		</div>
	{/if}

	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<CalendarDays class="size-3.5" />
			{m.bookings_date_time()}
			<span class="text-destructive">*</span>
		</FieldLabel>
		<div class="grid grid-cols-[1fr_auto] gap-2">
			<Popover.Root bind:open={dateOpen}>
				<Popover.Trigger class="w-full">
					{#snippet child({ props })}
						<Button {...props} variant="outline" class="w-full justify-between font-normal">
							{formatDate(date)}
							<ChevronDown class="text-muted-foreground" />
						</Button>
					{/snippet}
				</Popover.Trigger>
				<Popover.Content class="w-auto p-0" align="start">
					<Calendar
						type="single"
						value={date}
						captionLayout="dropdown"
						onValueChange={(value) => {
							if (!value) return;
							date = value;
							dateOpen = false;
						}}
					/>
				</Popover.Content>
			</Popover.Root>
			<Input
				type="time"
				class="w-32"
				bind:value={time}
				aria-label={m.class_sessions_start_time()}
				aria-invalid={errors.time ? true : undefined}
			/>
		</div>
		<FieldError errors={errors.time ? [{ message: errors.time }] : undefined} />
		{#if startsInPast && !errors.time}
			<p class="text-xs text-amber-600 dark:text-amber-500" role="status">
				{m.class_sessions_past_warning()}
			</p>
		{/if}
	</Field>

	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<UserRound class="size-3.5" />
			{m.class_sessions_provider()} <span class="text-destructive">*</span>
		</FieldLabel>
		<Select.Root type="single" bind:value={userId} disabled={isStandard}>
			<Select.Trigger class="w-full" aria-invalid={errors.userId ? true : undefined}>
				{providerName(userId) || m.class_sessions_select_provider()}
			</Select.Trigger>
			<Select.Content>
				{#each providers as user (user.id)}
					<Select.Item value={user.id}>{user.name.firstName} {user.name.lastName}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
		<FieldError errors={errors.userId ? [{ message: errors.userId }] : undefined} />
	</Field>

	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<UsersRound class="size-3.5" />
			{m.class_sessions_guests()}
		</FieldLabel>
		<GuestPicker {businessId} bind:guests seats={seatCount} />
	</Field>

	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<Video class="size-3.5" />
			{m.class_sessions_video_link()}
			<span class="font-normal text-muted-foreground">{m.common_optional()}</span>
		</FieldLabel>
		<Input
			type="url"
			placeholder="https://"
			bind:value={videoLink}
			aria-invalid={errors.videoLink ? true : undefined}
		/>
		<FieldError errors={errors.videoLink ? [{ message: errors.videoLink }] : undefined} />
	</Field>

	<Field>
		<FieldLabel class="flex items-center gap-1.5">
			<MessageSquare class="size-3.5" />
			{m.bookings_notes()}
			<span class="font-normal text-muted-foreground">{m.common_optional()}</span>
		</FieldLabel>
		<Textarea
			class="min-h-20 resize-none"
			placeholder={m.bookings_notes_placeholder()}
			bind:value={notes}
		/>
	</Field>
</FieldGroup>

<Dialog.Root bind:open={seatsDialogOpen}>
	<Dialog.Content class="max-w-sm" showCloseButton={false}>
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold"
				>{m.class_sessions_seats_dialog_title()}</Dialog.Title
			>
			<Dialog.Description class="text-xs text-muted-foreground">
				{m.class_sessions_seats_dialog_description({ from: seatCount, to: seatsDialogTarget })}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer class="flex justify-end gap-2">
			<Button variant="outline" size="sm" onclick={() => (seatsDialogOpen = false)}>
				{m.common_cancel()}
			</Button>
			<Button size="sm" onclick={confirmRaiseSeats}
				>{m.class_sessions_seats_dialog_confirm()}</Button
			>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
