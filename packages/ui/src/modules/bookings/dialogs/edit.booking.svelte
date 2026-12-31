<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { intlLocale } from '$lib/i18n/locale';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import DialogHeading from '$lib/components/dialog-heading.svelte';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { editBookingMutationOptions } from '../../api/booking/edit.booking.mutation';
	import { getServicesByBusinessQueryOptions } from '../../api/service/get.services.by.business.query';
	import { getFreeSlotsForUserQueryOptions } from '../../api/public-booking-page/get.free.slots.query';
	import { businessStore } from '$stores/business.svelte';
	import {
		CalendarDays,
		CalendarCog,
		ChevronDown,
		Clock,
		LoaderCircle,
		MessageSquare,
		UserRound
	} from '@lucide/svelte';
	import { getLocalTimeZone, today, type DateValue, parseDate } from '@internationalized/date';
	import { formatIsoInTimezone } from '@pikslots/datetime';
	import axios from 'axios';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { EditBookingSchema } from '../validations/edit-booking-schema';
	import { formatCost, formatDuration } from '$utils/format-time-duration';
	import { untrack } from 'svelte';
	import { getServicesByUserQueryOptions } from '../../api/service-user-assignment/get.services.by.user.query';
	import SlotPicker from '../components/slot-picker.svelte';
	import AvailabilityOverridePrompt from '../components/availability-override-prompt.svelte';
	import { teamMemberUnavailableReasons } from '../../api/booking/team.member.unavailable';
	import type { TeamMemberUnavailableReason } from '@pikslots/shared';
	import type { Slot } from '../components/slot-options';
	import StatusPicker from '../components/status-picker.svelte';
	import CustomerSearch from '../components/customer-search.svelte';
	import type { BookingEvent } from './view.booking.svelte';
	import type { BookingStatus, EditBookingRequest } from '@pikslots/shared';

	let {
		open = $bindable(false),
		booking,
		selectedUserId,
		selectedUserRole
	}: {
		open: boolean;
		booking: BookingEvent | null;
		selectedUserId: string;
		selectedUserRole: string;
	} = $props();

	const queryClient = useQueryClient();
	const businessId = $derived(businessStore.selectedBusiness?.id || '');
	const businessCurrency = $derived(businessStore.selectedBusiness?.locationDetails.currency);
	const assigneeUserId = $derived(selectedUserId || '');

	// ── Status ─────────────────────────────────────────────────────────────────
	let selectedStatus = $state<BookingStatus | ''>('');
	let statusError = $state(false);

	$effect(() => {
		if (selectedStatus) statusError = false;
	});

	// ── Cost / Duration overrides ──────────────────────────────────────────────
	let overrideCost = $state<string>('');
	let overrideDuration = $state<string>('');
	let durationUnit = $state<'mins' | 'hrs'>('mins');
	let bookingNotes = $state('');

	// ______ service Query _______________________________
	const isElevatedRole = $derived(
		selectedUserRole === 'Platform Owner' || selectedUserRole === 'Business Owner'
	);

	const elevatedServicesQuery = createQuery(() => ({
		...getServicesByBusinessQueryOptions(businessId),
		enabled: isElevatedRole && !!businessId
	}));

	const assignedServicesQuery = createQuery(() => ({
		...getServicesByUserQueryOptions(assigneeUserId),
		enabled: !isElevatedRole && !!assigneeUserId
	}));

	const services = $derived(
		isElevatedRole ? (elevatedServicesQuery.data ?? []) : (assignedServicesQuery.data ?? [])
	);

	// _________ Customer Search _____________________
	let customerSearch = $state('');

	// _____ edit_booking_mutation_____________________________

	const editMutation = createMutation(editBookingMutationOptions);

	// ── "Book anyway?" for a time the team member is off ────────────────────────
	let lastEdit = $state<{ bookingId: string; input: EditBookingRequest } | null>(null); // the edit last sent, kept to send again with the override
	let unavailableReasons = $state<TeamMemberUnavailableReason[]>([]);
	let overridePromptOpen = $state(false);

	function saveEdit(edit: { bookingId: string; input: EditBookingRequest }) {
		lastEdit = edit;
		editMutation.mutate(edit);
	}

	function saveAnyway() {
		overridePromptOpen = false;
		if (lastEdit) saveEdit({ ...lastEdit, input: { ...lastEdit.input, ignoreAvailability: true } });
	}

	let bookingDate = $state<DateValue>(today(getLocalTimeZone()));
	let bookingDateOpen = $state<boolean>(false);
	let bookingType = $state<string>('service');
	const businessTimezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone || getLocalTimeZone()
	);

	const dateString = $derived(
		`${bookingDate.year}-${String(bookingDate.month).padStart(2, '0')}-${String(bookingDate.day).padStart(2, '0')}`
	);

	// ── Notify prompt: for a cancellation, and for changes to an appointment that has already started ──
	let notifyPromptOpen = $state(false);
	let notifyPromptAbout = $state<'cancellation' | 'confirmation' | 'changes'>('changes');
	let pendingInput = $state<EditBookingRequest | null>(null);

	/**
	 * What to ask the user before saving, if anything. Only asked when the API
	 * would email the customer anyway:
	 * - `cancellation`: the status becomes Cancelled, the Cancellations switch
	 *   is on and the customer is the same
	 * - `confirmation`: a pending or cancelled booking becomes Confirmed, the
	 *   Confirmations switch is on and the customer is the same
	 * - `changes`: the appointment has already started, the Changes switch is
	 *   on, the customer is the same and the time, service or team member changed
	 */
	function customerEmailToAskAbout(
		current: BookingEvent,
		input: EditBookingRequest
	): 'cancellation' | 'confirmation' | 'changes' | null {
		const notifications = businessStore.selectedBusiness?.customerNotifications;
		const sameCustomer = input.customerId === current.customerId;
		if (!sameCustomer) return null;

		if (input.status === 'cancelled')
			return current.status !== 'cancelled' && (notifications?.notifyBookingCancellations ?? true)
				? 'cancellation'
				: null;
		if (input.status === 'no_show') return null; // the customer hears nothing about a no-show
		const wasUnconfirmed = current.status === 'cancelled' || current.status === 'pending';
		if (wasUnconfirmed && input.status === 'confirmed')
			return (notifications?.notifyBookingConfirmation ?? true) ? 'confirmation' : null; // the confirmation carries the new details, so no separate email about changes
		if (current.status === 'cancelled') return null; // made active again without being confirmed: nobody is emailed

		const hasStarted = current.start.getTime() <= Date.now();
		const changesOn = notifications?.notifyBookingChanges ?? true;
		const customerFacingChange =
			Date.parse(input.bookingStartTime) !== current.start.getTime() ||
			Date.parse(input.bookingEndTime) !== current.end.getTime() ||
			input.serviceId !== current.serviceId ||
			input.userId !== current.userId;
		return hasStarted && changesOn && customerFacingChange ? 'changes' : null;
	}

	function saveWithNotify(notifyCustomer: boolean) {
		if (!booking || !pendingInput) return;
		saveEdit({
			bookingId: booking.id,
			input: { ...pendingInput, notifyCustomer }
		});
		notifyPromptOpen = false;
		pendingInput = null;
	}

	// ── Superform ────────────────────────────────────────────────────────────────

	const { form, errors, enhance, submit, reset } = superForm(
		{
			serviceId: '',
			classId: '',
			customerId: '',
			startTime: '',
			endTime: ''
		},
		{
			validators: zod(EditBookingSchema),
			SPA: true,
			resetForm: false,
			onUpdate: async ({ form }) => {
				if (form.valid && booking) {
					const service = services.find((s) => s.id === form.data.serviceId);
					if (!service) {
						toast.error(m.common_refresh_and_retry());
						return;
					}

					// Left empty, the booking keeps its price and duration (or takes the new
					// service's when the service changed).
					const cost = overrideCost !== '' ? Math.round(parseFloat(overrideCost) * 100) : undefined;
					const durationInMins =
						overrideDuration !== ''
							? durationUnit === 'hrs'
								? Math.round(parseFloat(overrideDuration) * 60)
								: parseInt(overrideDuration, 10)
							: undefined;

					const input: EditBookingRequest = {
						bookingStartTime: form.data.startTime,
						bookingEndTime: form.data.endTime,
						serviceId: form.data.serviceId,
						userId: assigneeUserId,
						customerId: form.data.customerId,
						...(selectedStatus ? { status: selectedStatus } : {}),
						...(bookingNotes.trim() ? { notes: bookingNotes.trim() } : {}),
						...(cost !== undefined && !Number.isNaN(cost) ? { cost } : {}),
						...(durationInMins !== undefined && !Number.isNaN(durationInMins)
							? { durationInMins }
							: {})
					};

					const askAbout = customerEmailToAskAbout(booking, input);
					if (askAbout) {
						notifyPromptAbout = askAbout;
						pendingInput = input;
						notifyPromptOpen = true;
						return;
					}

					saveEdit({ bookingId: booking.id, input });
				}
			}
		}
	);

	const selectedService = $derived(services.find((s) => s.id === $form.serviceId));

	/** Shows minutes in the unit picked next to the Duration field. */
	function formatDurationInput(mins: number) {
		return durationUnit === 'mins' ? String(mins) : String((mins / 60).toFixed(1));
	}

	// Price and duration start from the booking's own values while it keeps its
	// service, and from the service's list values once another service is picked.
	$effect(() => {
		const _serviceId = selectedService?.id;
		untrack(() => {
			if (selectedService && booking && selectedService.id === booking.serviceId) {
				overrideCost = (booking.serviceSnapshot.cost / 100).toFixed(2);
				overrideDuration = formatDurationInput(booking.serviceSnapshot.durationInMins);
			} else if (selectedService) {
				overrideCost = (selectedService.cost / 100).toFixed(2);
				overrideDuration = formatDurationInput(selectedService.durationInMins);
			} else {
				overrideCost = '';
				overrideDuration = '';
			}
		});
	});

	// ── Free Slots Query ─────────────────────────────────────────────────────────

	const freeSlotsQuery = createQuery(() => ({
		...getFreeSlotsForUserQueryOptions({
			userId: assigneeUserId,
			businessId,
			date: dateString,
			durationInMins: selectedService?.durationInMins ?? 60,
			bufferTimeInMins: selectedService?.bufferTimeInMins ?? 0,
			businessTimezone,
			// Staff can book at short notice.
			ignoreLeadTime: true
		}),
		enabled: !!businessId && !!assigneeUserId && !!selectedService && dateString.length > 0,
		placeholderData: (keepPreviousData) => keepPreviousData
	}));

	const freeSlots = $derived(freeSlotsQuery.data ?? []);

	/** Resets all form fields, overrides, label, and customer state to defaults. */
	function resetForm() {
		bookingDate = today(getLocalTimeZone());
		bookingType = 'service';
		customerSearch = '';
		selectedStatus = '';
		statusError = false;
		overrideCost = '';
		overrideDuration = '';
		durationUnit = 'mins';
		bookingNotes = '';
		reset({
			data: {
				serviceId: '',
				classId: '',
				customerId: '',
				startTime: '',
				endTime: ''
			}
		});
	}

	/** Formats a DateValue into a human-readable date string (e.g. "Mon, 12 Oct 2026"). */
	function formatDate(value: DateValue) {
		return value.toDate(getLocalTimeZone()).toLocaleDateString(intlLocale('en-GB'), {
			weekday: 'short',
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	}

	/** Checks whether a given date falls on Saturday or Sunday. */
	function isWeekend(date: DateValue) {
		const day = date.toDate(getLocalTimeZone()).getDay();
		return day === 0 || day === 6;
	}

	/** Picking a slot sets both start and end time. */
	function onSlotSelect(slot: Slot) {
		$form.startTime = slot.startTime;
		$form.endTime = slot.endTime;
	}

	$effect(() => {
		if (editMutation.isSuccess) {
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-user'] });
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-customer'] });
			toast.success(m.bookings_updated());
			open = false;
			resetForm();
			editMutation.reset();
		}

		if (editMutation.isError) {
			const error = editMutation.error;
			const reasons = teamMemberUnavailableReasons(error);
			if (reasons) {
				unavailableReasons = reasons;
				overridePromptOpen = true;
				editMutation.reset();
			} else if (axios.isAxiosError(error)) {
				toast.error(error?.response?.data?.message ?? m.bookings_update_failed());
			}
		}
	});

	// Pre-fill form when dialog opens with booking data
	$effect(() => {
		if (open && booking) {
			bookingDate = parseDate(
				formatIsoInTimezone(booking.start.toISOString(), businessTimezone, 'yyyy-MM-dd')
			);
			$form.serviceId = booking.serviceId;
			$form.customerId = booking.customerId;
			$form.startTime = booking.start.toISOString();
			$form.endTime = booking.end.toISOString();
			selectedStatus = booking.status;
			bookingNotes = booking.notes ?? '';

			// Pre-fill customer search display
			if (booking.guests.length > 0) {
				customerSearch = booking.guests[0].name;
			}
		}
	});

	$effect(() => {
		const slots = freeSlots;
		untrack(() => {
			if (slots.length > 0 && !$form.startTime) {
				$form.startTime = slots[0].startTime;
				$form.endTime = slots[0].endTime;
			}
		});
	});
</script>

<Dialog.Root
	bind:open
	onOpenChange={(v) => {
		if (!v) resetForm();
	}}
>
	<Dialog.Content class="flex max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
		<DialogHeading
			icon={CalendarCog}
			title={m.bookings_edit_title()}
			description={m.bookings_edit_description()}
		/>

		<form method="POST" use:enhance class="flex min-h-0 flex-1 flex-col">
			<Tabs.Root bind:value={bookingType} class="flex min-h-0 w-full flex-1 flex-col gap-0">
				<div class="flex items-center justify-between gap-2 px-5 pt-3">
					<Tabs.List variant="line" class="justify-start px-0">
						<Tabs.Trigger value="service" class="cursor-pointer"
							>{m.bookings_service()}</Tabs.Trigger
						>
					</Tabs.List>
					<StatusPicker
						bind:value={selectedStatus}
						invalid={statusError}
						start={$form.startTime ? new Date($form.startTime) : null}
					/>
				</div>

				<!-- ── Services Tab ────────────────────────────────────────────── -->

				<Tabs.Content value="service" class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
					<FieldGroup class="gap-5">
						<Field>
							<FieldLabel class="flex items-center gap-1.5">
								<span
									class="inline-block size-3 shrink-0 rounded-full"
									style="background-color: {selectedService?.colorCode ||
										booking?.color ||
										'var(--muted-foreground)'}"
								></span>
								{m.bookings_service()} <span class="text-destructive">*</span>
							</FieldLabel>
							<Select.Root type="single" bind:value={$form.serviceId}>
								<Select.Trigger
									class="w-full"
									disabled={services.length === 0}
									aria-invalid={$errors.serviceId ? true : undefined}
								>
									{$form.serviceId ? selectedService?.title : m.bookings_select_service()}
								</Select.Trigger>
								<Select.Content>
									{#if services.length === 0}
										<Select.Item disabled value="No service available"
											>{m.bookings_no_services()}</Select.Item
										>
									{:else}
										{#each services as service (service.id)}
											<Select.Item value={service.id}>
												<span
													class="size-2.5 shrink-0 rounded-full"
													style="background-color: {service.colorCode}"
												></span>
												<span class="flex-1 truncate">{service.title}</span>
												<span class="text-muted-foreground">
													{formatDuration(service.durationInMins)} · {formatCost(
														service.cost / 100,
														businessCurrency || '$'
													)}
												</span>
											</Select.Item>
										{/each}
									{/if}
								</Select.Content>
							</Select.Root>
							<FieldError errors={$errors.serviceId?.map((e) => ({ message: e }))} />
						</Field>

						{#if selectedService}
							<div class="grid grid-cols-2 gap-3">
								<Field>
									<FieldLabel>{m.bookings_price()}</FieldLabel>
									<InputGroup.Root>
										<InputGroup.Addon>
											<InputGroup.Text>{businessCurrency || '$'}</InputGroup.Text>
										</InputGroup.Addon>
										<InputGroup.Input
											type="number"
											step="0.01"
											min="0"
											placeholder={(selectedService.cost / 100).toFixed(2)}
											bind:value={overrideCost}
										/>
									</InputGroup.Root>
								</Field>
								<Field>
									<FieldLabel>{m.bookings_duration()}</FieldLabel>
									<div class="flex">
										<InputGroup.Root class="min-w-0 flex-1">
											<InputGroup.Addon><Clock /></InputGroup.Addon>
											<InputGroup.Input
												type="number"
												step="1"
												min="1"
												placeholder={durationUnit === 'mins'
													? String(selectedService.durationInMins)
													: String((selectedService.durationInMins / 60).toFixed(1))}
												bind:value={overrideDuration}
											/>
										</InputGroup.Root>
										<Select.Root type="single" bind:value={durationUnit}>
											<Select.Trigger class="w-18 shrink-0 border-l-0">
												{durationUnit === 'mins' ? m.duration_unit_mins() : m.duration_unit_hrs()}
											</Select.Trigger>
											<Select.Content>
												<Select.Item value="mins">{m.duration_unit_mins()}</Select.Item>
												<Select.Item value="hrs">{m.duration_unit_hrs()}</Select.Item>
											</Select.Content>
										</Select.Root>
									</div>
								</Field>
							</div>
						{/if}

						<Field>
							<FieldLabel class="flex items-center gap-1.5">
								<CalendarDays class="size-3.5" />
								{m.bookings_date_time()}
								<span class="text-destructive">*</span>
							</FieldLabel>
							<Popover.Root bind:open={bookingDateOpen}>
								<Popover.Trigger class="w-full">
									{#snippet child({ props })}
										<Button {...props} variant="outline" class="w-full justify-between font-normal">
											{formatDate(bookingDate)}
											<ChevronDown class="text-muted-foreground" />
										</Button>
									{/snippet}
								</Popover.Trigger>
								<Popover.Content class="w-auto p-0" align="start">
									<Calendar
										type="single"
										value={bookingDate}
										captionLayout="dropdown"
										minValue={today(getLocalTimeZone())}
										isDateDisabled={selectedService ? isWeekend : undefined}
										onValueChange={(value) => {
											if (!value) return;
											bookingDate = value;
											bookingDateOpen = false;
										}}
									/>
								</Popover.Content>
							</Popover.Root>
							<SlotPicker
								slots={freeSlots}
								startTime={$form.startTime}
								endTime={$form.endTime}
								timezone={businessTimezone}
								loading={freeSlotsQuery.isFetching && !!selectedService}
								disabled={!selectedService}
								customTime={{
									date: dateString,
									durationInMins: selectedService?.durationInMins ?? 60
								}}
								onSelect={onSlotSelect}
							/>
							<FieldError
								errors={($errors.startTime ?? $errors.endTime)?.map((e) => ({ message: e }))}
							/>
						</Field>

						<Field>
							<CustomerSearch
								{businessId}
								bind:customerId={$form.customerId}
								bind:search={customerSearch}
								invalid={!!$errors.customerId}
							>
								{#snippet label()}
									<FieldLabel class="flex items-center gap-1.5">
										<UserRound class="size-3.5" />
										{m.bookings_customer()} <span class="text-destructive">*</span>
									</FieldLabel>
								{/snippet}
							</CustomerSearch>
							<FieldError errors={$errors.customerId?.map((e) => ({ message: e }))} />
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
								bind:value={bookingNotes}
							/>
						</Field>
					</FieldGroup>
				</Tabs.Content>
			</Tabs.Root>

			<div
				class="flex flex-col-reverse gap-2 border-t bg-muted/30 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
			>
				<p
					class="text-xs text-muted-foreground {statusError && !selectedStatus
						? ''
						: 'hidden sm:block'}"
				>
					{#if statusError && !selectedStatus}
						<span class="text-destructive">{m.bookings_status_required_save()}</span>
					{:else}
						<span class="text-destructive">*</span> {m.common_required()}
					{/if}
				</p>
				<div class="flex gap-2">
					<Button
						type="button"
						variant="ghost"
						class="flex-1 sm:flex-none"
						onclick={() => (open = false)}
						disabled={editMutation.isPending}
					>
						{m.common_cancel()}
					</Button>
					{#if bookingType === 'service'}
						<Button
							type="button"
							class="flex-1 sm:flex-none"
							onclick={() => {
								if (!selectedStatus) {
									statusError = true;
									return;
								}
								statusError = false;
								submit();
							}}
							disabled={editMutation.isPending}
						>
							{#if editMutation.isPending}
								<LoaderCircle class="animate-spin" /> {m.common_saving()}
							{:else}
								{m.common_save_changes()}
							{/if}
						</Button>
					{:else}
						<Button type="button" disabled>{m.common_coming_soon()}</Button>
					{/if}
				</div>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root
	bind:open={notifyPromptOpen}
	onOpenChange={(v) => {
		if (!v) pendingInput = null;
	}}
>
	<Dialog.Content class="max-w-sm">
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold">{m.bookings_notify_past_title()}</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				{#if notifyPromptAbout === 'cancellation'}
					{m.bookings_notify_cancel_description({
						name: booking?.guests[0]?.name ?? ''
					})}
				{:else if notifyPromptAbout === 'confirmation'}
					{m.bookings_notify_confirm_description({
						name: booking?.guests[0]?.name ?? ''
					})}
				{:else}
					{m.bookings_notify_past_description({
						name: booking?.guests[0]?.name ?? ''
					})}
				{/if}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer class="flex justify-end gap-2">
			<Button variant="outline" size="sm" onclick={() => saveWithNotify(false)}>
				{m.bookings_notify_past_skip()}
			</Button>
			<Button size="sm" onclick={() => saveWithNotify(true)}>
				{m.bookings_notify_past_send()}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<AvailabilityOverridePrompt
	bind:open={overridePromptOpen}
	reasons={unavailableReasons}
	onConfirm={saveAnyway}
/>
