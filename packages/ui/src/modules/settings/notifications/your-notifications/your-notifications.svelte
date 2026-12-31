<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import type { AxiosError } from 'axios';
	import { APPOINTMENT_REMINDER_MINUTES_BEFORE } from '@pikslots/shared';
	import type { BaseErrorResponse, SupportedSoundTypes } from '@pikslots/shared';
	import {
		playSound,
		setNotificationSoundPreferences,
		setReminderSoundType
	} from '$lib/realtime/notification-sound';
	import { toast } from 'svelte-sonner';
	import { authStore } from '$stores/auth.svelte';
	import { getUserProfileQueryOptions } from '../../../api/user/get.user.profile.query';
	import { updateNotificationPreferences } from '../../../api/user/update.notification.preferences.mutation';
	import { updateAppointmentReminders } from '../../../api/user/update.appointment.reminders.mutation';
	import type {
		UpdateAppointmentRemindersInput,
		UpdateAppointmentRemindersResult,
		UpdateNotificationPreferencesInput,
		UpdateNotificationPreferencesResult,
		UserProfileModel
	} from '../../../api/user/models/user-model';

	type NotificationMode = 'all' | 'focus' | 'none';

	const queryClient = useQueryClient();
	const profileQuery = createQuery(() => getUserProfileQueryOptions());
	const preferences = $derived(profileQuery.data?.notificationPreferences);
	const reminders = $derived(profileQuery.data?.appointmentReminders);

	// Standard and Enhanced users only get notifications for their own bookings, so they
	// can't choose "All". The API treats a saved "all" as "focus" for them, so show that.
	const role = $derived(authStore.getPayloadData()?.role);
	const canChooseAll = $derived(role !== 'Standard' && role !== 'Enhanced');
	const savedMode = $derived<NotificationMode | undefined>(
		preferences && !canChooseAll && preferences.notificationMode === 'all'
			? 'focus'
			: preferences?.notificationMode
	);

	// ── Your notifications ─────────────────────────────────────────
	let notificationMode = $state<NotificationMode>('all');
	let soundEnabled = $state(true);
	let soundType = $state<SupportedSoundTypes>('chime');

	// ── Appointment reminders ──────────────────────────────────────
	let reminderEnabled = $state(true);
	let reminderMinutesBefore = $state(10);
	let reminderSoundType = $state<SupportedSoundTypes>('chime');

	function resetToSaved() {
		if (!preferences || !savedMode || !reminders) return;
		notificationMode = savedMode;
		soundEnabled = preferences.soundEnabled;
		soundType = preferences.soundType;
		reminderEnabled = reminders.reminderEnabled;
		reminderMinutesBefore = reminders.reminderMinutesBefore;
		reminderSoundType = reminders.reminderSoundType;
	}

	$effect(resetToSaved);

	const preferencesDirty = $derived(
		!!preferences &&
			(notificationMode !== savedMode ||
				soundEnabled !== preferences.soundEnabled ||
				soundType !== preferences.soundType)
	);
	const remindersDirty = $derived(
		!!reminders &&
			(reminderEnabled !== reminders.reminderEnabled ||
				reminderMinutesBefore !== reminders.reminderMinutesBefore ||
				reminderSoundType !== reminders.reminderSoundType)
	);
	const isDirty = $derived(preferencesDirty || remindersDirty);

	const updateMutation = createMutation<
		UpdateNotificationPreferencesResult,
		AxiosError<BaseErrorResponse>,
		UpdateNotificationPreferencesInput
	>(() => ({
		mutationFn: updateNotificationPreferences,
		onSuccess: (notificationPreferences) => {
			queryClient.setQueryData<UserProfileModel>(
				getUserProfileQueryOptions().queryKey,
				(profile) => (profile ? { ...profile, notificationPreferences } : profile)
			);
			setNotificationSoundPreferences(notificationPreferences);
		}
	}));

	const updateRemindersMutation = createMutation<
		UpdateAppointmentRemindersResult,
		AxiosError<BaseErrorResponse>,
		UpdateAppointmentRemindersInput
	>(() => ({
		mutationFn: updateAppointmentReminders,
		onSuccess: (appointmentReminders) => {
			queryClient.setQueryData<UserProfileModel>(
				getUserProfileQueryOptions().queryKey,
				(profile) => (profile ? { ...profile, appointmentReminders } : profile)
			);
			setReminderSoundType(appointmentReminders.reminderSoundType);
		}
	}));

	const isSaving = $derived(updateMutation.isPending || updateRemindersMutation.isPending);

	// The page has one Save button for two settings, each with its own endpoint
	async function handleSave() {
		if (!preferences || !reminders) return;
		try {
			await Promise.all([
				preferencesDirty
					? updateMutation.mutateAsync({ notificationMode, soundEnabled, soundType })
					: null,
				remindersDirty
					? updateRemindersMutation.mutateAsync({
							reminderEnabled,
							reminderMinutesBefore,
							reminderSoundType
						})
					: null
			]);
			toast.success(m.notif_settings_yours_saved());
		} catch (error) {
			toast.error(
				(error as AxiosError<BaseErrorResponse>).response?.data?.message ?? m.common_save_failed()
			);
		}
	}

	function handleCancel() {
		resetToSaved();
	}

	const notificationSounds: { value: SupportedSoundTypes; label: string }[] = [
		{ value: 'chime', label: m.notif_settings_sound_chime() },
		{ value: 'whistle', label: m.notif_settings_sound_whistle() }
	];
	const soundTypeLabel = $derived(
		notificationSounds.find((sound) => sound.value === soundType)?.label ?? ''
	);

	const reminderSoundLabel = $derived(
		notificationSounds.find((sound) => sound.value === reminderSoundType)?.label ?? ''
	);

	const reminderTimeLabel = (minutes: number) =>
		minutes === 60
			? m.notif_settings_reminder_hour_before()
			: m.notif_settings_reminder_minutes_before({ minutes });

	// A time saved before the choices existed still shows, next to them
	const reminderTimes = $derived(
		[...new Set([...APPOINTMENT_REMINDER_MINUTES_BEFORE, reminderMinutesBefore])].sort(
			(a, b) => a - b
		)
	);
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.notifications_title()}</h1>
		<div class="flex items-center gap-2">
			<Button variant="outline" size="sm" onclick={handleCancel} disabled={!isDirty || isSaving}>
				{m.common_cancel()}
			</Button>
			<Button size="sm" onclick={handleSave} disabled={!isDirty || isSaving}>
				{isSaving ? m.common_saving() : m.common_save()}
			</Button>
		</div>
	</div>

	<div class="flex w-full max-w-3xl flex-col gap-6 px-4 py-4 sm:px-6">
		<!-- Your notifications -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<h2 class="text-sm font-semibold">{m.notif_settings_yours_title()}</h2>
				<span class="text-xs text-muted-foreground">{m.notif_settings_yours_subtitle()}</span>
			</div>

			<div class="flex flex-col gap-3">
				{#if canChooseAll}
					<!-- All -->
					<label class="flex cursor-pointer items-start gap-3">
						<input
							type="radio"
							name="notificationMode"
							value="all"
							bind:group={notificationMode}
							class="mt-0.5 accent-primary"
						/>
						<div class="flex flex-col gap-0.5">
							<span class="text-xs font-medium">{m.common_all()}</span>
							<span class="text-xs text-muted-foreground">{m.notif_settings_all_hint()}</span>
						</div>
					</label>
				{/if}

				<!-- Focus mode -->
				<label class="flex cursor-pointer items-start gap-3">
					<input
						type="radio"
						name="notificationMode"
						value="focus"
						bind:group={notificationMode}
						class="mt-0.5 accent-primary"
					/>
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.notif_settings_focus()}</span>
						<span class="text-xs text-muted-foreground">{m.notif_settings_focus_hint()}</span>
					</div>
				</label>

				<!-- None -->
				<label class="flex cursor-pointer items-start gap-3">
					<input
						type="radio"
						name="notificationMode"
						value="none"
						bind:group={notificationMode}
						class="mt-0.5 accent-primary"
					/>
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.notif_settings_none()}</span>
						<span class="text-xs text-muted-foreground">{m.notif_settings_none_hint()}</span>
					</div>
				</label>
			</div>
		</div>

		<!-- Sound -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<h2 class="text-sm font-semibold">{m.notif_settings_sound()}</h2>
				<span class="text-xs text-muted-foreground">{m.notif_settings_sound_hint()}</span>
			</div>

			<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
				<div class="flex items-start gap-3">
					<Checkbox bind:checked={soundEnabled} class="mt-0.5" />
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.notif_settings_sound_toggle()}</span>
						<span class="text-xs text-muted-foreground">{m.notif_settings_sound_toggle_hint()}</span
						>
					</div>
				</div>
				<Select.Root
					type="single"
					bind:value={() => soundType, (value) => (soundType = value as SupportedSoundTypes)}
					onValueChange={(value) => playSound(value as SupportedSoundTypes)}
					disabled={!soundEnabled}
				>
					<Select.Trigger class="w-32 shrink-0 text-xs">{soundTypeLabel}</Select.Trigger>
					<Select.Content>
						{#each notificationSounds as sound (sound.value)}
							<Select.Item value={sound.value}>{sound.label}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
				<div class="flex items-start gap-3">
					<Checkbox bind:checked={reminderEnabled} class="mt-0.5" />
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.notif_settings_appointment_reminders()}</span>
						<span class="text-xs text-muted-foreground"
							>{m.notif_settings_appointment_reminders_hint()}</span
						>
					</div>
				</div>
				<div class="flex shrink-0 items-center gap-2">
					<Select.Root
						type="single"
						bind:value={
							() => String(reminderMinutesBefore),
							(value) => (reminderMinutesBefore = Number(value))
						}
						disabled={!reminderEnabled}
					>
						<Select.Trigger class="w-40 text-xs">
							{reminderTimeLabel(reminderMinutesBefore)}
						</Select.Trigger>
						<Select.Content>
							{#each reminderTimes as minutes (minutes)}
								<Select.Item value={String(minutes)}>{reminderTimeLabel(minutes)}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					<!-- A reminder is silent while notification sounds are off -->
					<Select.Root
						type="single"
						bind:value={
							() => reminderSoundType, (value) => (reminderSoundType = value as SupportedSoundTypes)
						}
						onValueChange={(value) => playSound(value as SupportedSoundTypes)}
						disabled={!reminderEnabled || !soundEnabled}
					>
						<Select.Trigger class="w-32 text-xs">{reminderSoundLabel}</Select.Trigger>
						<Select.Content>
							{#each notificationSounds as sound (sound.value)}
								<Select.Item value={sound.value}>{sound.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			</div>
		</div>
	</div>
</div>
