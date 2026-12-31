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
	import { registerBookingMutationOptions } from '../../api/booking/register.booking.mutation';
	import { getServicesByBusinessQueryOptions } from '../../api/service/get.services.by.business.query';
	import { getFreeSlotsForUserQueryOptions } from '../../api/public-booking-page/get.free.slots.query';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import {
		CalendarDays,
		CalendarPlus,
		ChevronDown,
		Clock,
		LoaderCircle,
		MessageSquare,
		UserRound
	} from '@lucide/svelte';
	import { getLocalTimeZone, today, type DateValue } from '@internationalized/date';
	import axios from 'axios';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { CreateBookingSchema } from '../validations/create-booking-schema';
	import { formatCost, formatDuration } from '$utils/format-time-duration';
	import { untrack, tick } from 'svelte';
	import { getServicesByUserQueryOptions } from '../../api/service-user-assignment/get.services.by.user.query';
	import { getUsersByServiceQueryOptions } from '../../api/service-user-assignment/get.users.by.service.query';
	import SlotPicker from '../components/slot-picker.svelte';
	import AvailabilityOverridePrompt from '../components/availability-override-prompt.svelte';
	import { teamMemberUnavailableReasons } from '../../api/booking/team.member.unavailable';
	import type {
		BookingStatus,
		RegisterBookingRequest,
		TeamMemberUnavailableReason
	} from '@pikslots/shared';
	import type { Slot } from '../components/slot-options';
	import LabelPicker from '../components/label-picker.svelte';
	import StatusPicker from '../components/status-picker.svelte';
	import CustomerSearch from '../components/customer-search.svelte';
	import ClassSessionForm, {
		type ClassSessionFormInitial,
		type ClassSessionFormValues
	} from '../components/class-session-form.svelte';
	import {
		invalidateClassSessions,
		registerClassSessionMutationOptions
	} from '../../api/class-session/class.session.mutations';
	import { seatsExceededDetails } from '../../api/class-session/seats.exceeded';

	let {
		open = $bindable(false),
		selectedUserId,
		initialBookingDate,
		initialCustomer,
		initialClassSession,
		selectedUserRole
	}: {
		open: boolean;
		selectedUserId: string;
		initialBookingDate?: DateValue;
		/** Pre-selects this customer when the dialog opens. */
		initialCustomer?: { id: string; name: string };
		/** Prefills the Classes tab, e.g. when duplicating a session. */
		initialClassSession?: ClassSessionFormInitial | null;
		selectedUserRole: string;
	} = $props();

	const queryClient = useQueryClient();
	const jwtPayload = $derived(authStore.getPayloadData());
	const businessId = $derived(businessStore.selectedBusiness?.id || '');
	const businessCurrency = $derived(businessStore.selectedBusiness?.locationDetails.currency);
	const signedInUserId = $derived(jwtPayload?.userId ?? '');

	// ── Status (a booking) and label (a class session) ─────────────────────────
	let selectedStatus = $state<BookingStatus | ''>('');
	let statusError = $state(false);
	let selectedLabel = $state('');
	let labelError = $state(false);

	$effect(() => {
		if (selectedStatus) statusError = false;
	});

	$effect(() => {
		if (selectedLabel) labelError = false;
	});

	// ── Cost / Duration overrides ──────────────────────────────────────────────
	let overrideCost = $state<string>('');
	let overrideDuration = $state<string>('');
	let durationUnit = $state<'mins' | 'hrs'>('mins');
	let serviceSelectOpen = $state(false);
	let bookingNotes = $state('');

	// ______ service Query _______________________________
	// Mirrors Booking.canRegisterBooking: these roles can book for anyone in the business,
	// Standard users only for themselves
	const canBookForOthers = $derived(
		['Platform Owner', 'Business Owner', 'Admin', 'Enhanced'].includes(
			selectedUserRole || jwtPayload?.role || ''
		)
	);

	const businessServicesQuery = createQuery(() => ({
		...getServicesByBusinessQueryOptions(businessId),
		enabled: canBookForOthers && !!businessId
	}));

	const ownServicesQuery = createQuery(() => ({
		...getServicesByUserQueryOptions(signedInUserId),
		enabled: !canBookForOthers && !!signedInUserId
	}));

	const services = $derived(
		canBookForOthers ? (businessServicesQuery.data ?? []) : (ownServicesQuery.data ?? [])
	);

	// ── Team member ────────────────────────────────────────────────────────────
	// Who provides the service: picked from the team members who offer it
	let assigneeUserId = $state('');

	// ── Class session ──────────────────────────────────────────────────────────
	let classForm = $state<ReturnType<typeof ClassSessionForm> | null>(null);
	const registerClassSessionMutation = createMutation(registerClassSessionMutationOptions);

	function onClassSessionSubmit(values: ClassSessionFormValues) {
		if (!businessId) {
			toast.error(m.common_refresh_and_retry());
			return;
		}
		registerClassSessionMutation.mutate({
			businessId,
			classId: values.classId,
			userId: values.userId,
			startTime: values.startTime,
			endTime: values.endTime,
			cost: values.cost,
			durationInMins: values.durationInMins,
			seats: values.seats,
			customerIds: values.customerIds,
			...(selectedLabel.trim() ? { label: selectedLabel.trim() } : {}),
			...(values.notes ? { notes: values.notes } : {}),
			...(values.videoLink ? { videoLink: values.videoLink } : {})
		});
	}

	$effect(() => {
		if (registerClassSessionMutation.isSuccess) {
			invalidateClassSessions(queryClient);
			toast.success(m.class_sessions_created());
			open = false;
			resetForm();
			registerClassSessionMutation.reset();
		}

		if (registerClassSessionMutation.isError) {
			const error = registerClassSessionMutation.error;
			const seats = seatsExceededDetails(error);
			if (seats) classForm?.askToRaiseSeats(seats.guests);
			else toast.error(error?.response?.data?.message ?? m.class_sessions_create_failed());
			registerClassSessionMutation.reset();
		}
	});

	$effect(() => {
		if (open && initialClassSession) bookingType = 'class';
	});

	/** Enter in a class field would submit the outer (service) form. */
	function blockEnterSubmit(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (event.key === 'Enter' && target.tagName === 'INPUT') event.preventDefault();
	}

	// _________ Customer Search _____________________
	let customerSearch = $state('');

	// _____ register_booking_mutation_____________________________

	const registerMutation = createMutation(registerBookingMutationOptions);

	// ── "Book anyway?" for a time the team member is off ────────────────────────
	let pendingBooking = $state<RegisterBookingRequest | null>(null); // the booking last sent, kept to send again with the override
	let unavailableReasons = $state<TeamMemberUnavailableReason[]>([]);
	let overridePromptOpen = $state(false);

	function registerBooking(input: RegisterBookingRequest) {
		pendingBooking = input;
		registerMutation.mutate(input);
	}

	function bookAnyway() {
		overridePromptOpen = false;
		if (pendingBooking) registerBooking({ ...pendingBooking, ignoreAvailability: true });
	}

	let customStartTime = $state(''); // the start time staff typed in, which the free slots don't have

	let bookingDate = $state<DateValue>(today(getLocalTimeZone()));
	let bookingDateOpen = $state<boolean>(false);
	let bookingType = $state<string>('service');

	/** What to say under the form when the Create button was pressed without a status or label. */
	const pickerError = $derived(
		bookingType === 'service'
			? statusError && !selectedStatus
				? m.bookings_status_required_create()
				: ''
			: labelError && !selectedLabel.trim()
				? m.bookings_label_required_create()
				: ''
	);
	const businessTimezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone || getLocalTimeZone()
	);

	const dateString = $derived(
		`${bookingDate.year}-${String(bookingDate.month).padStart(2, '0')}-${String(bookingDate.day).padStart(2, '0')}`
	);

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
			validators: zod(CreateBookingSchema),
			SPA: true,
			resetForm: false,
			onUpdate: async ({ form }) => {
				if (form.valid) {
					const service = services.find((s) => s.id === form.data.serviceId);
					if (!service || !businessId) {
						toast.error(m.common_refresh_and_retry());
						return;
					}

					const costCents =
						overrideCost !== '' ? Math.round(parseFloat(overrideCost) * 100) : service.cost;
					const durationMins =
						overrideDuration !== ''
							? durationUnit === 'hrs'
								? Math.round(parseFloat(overrideDuration) * 60)
								: parseInt(overrideDuration, 10)
							: service.durationInMins;

					registerBooking({
						bookingStartTime: form.data.startTime,
						bookingEndTime: form.data.endTime,
						businessId,
						serviceId: form.data.serviceId,
						userId: assigneeUserId,
						customerId: form.data.customerId,
						...(selectedStatus ? { status: selectedStatus } : {}),
						...(bookingNotes.trim() ? { notes: bookingNotes.trim() } : {}),
						serviceSnapshot: {
							title: service.title,
							durationInMins: durationMins,
							cost: costCents,
							colorCode: service.colorCode
						}
					});
				}
			}
		}
	);

	const selectedService = $derived(services.find((s) => s.id === $form.serviceId));
	const selectedServiceId = $derived(selectedService?.id);

	const serviceTeamQuery = createQuery(() =>
		getUsersByServiceQueryOptions($form.serviceId || null)
	);
	const serviceTeam = $derived(serviceTeamQuery.data ?? []);
	const noTeamMember = $derived(
		canBookForOthers && !!selectedService && serviceTeamQuery.isSuccess && serviceTeam.length === 0
	);

	function teamMemberName(id: string) {
		const member = serviceTeam.find((user) => user.id === id);
		return member ? `${member.firstName} ${member.lastName}` : '';
	}

	// Pick who provides the service. Standard users always book for themselves. Otherwise keep
	// the current choice if they offer the new service, else prefer the user the dialog was
	// opened for, then the signed-in user, then the first team member who offers it.
	$effect(() => {
		if (!canBookForOthers) {
			assigneeUserId = signedInUserId;
			return;
		}
		const team = serviceTeam;
		const serviceId = $form.serviceId;
		untrack(() => {
			if (!serviceId || !serviceTeamQuery.isSuccess) return;
			const offers = (id: string) => !!id && team.some((user) => user.id === id);
			if (offers(assigneeUserId)) return;
			assigneeUserId = [selectedUserId, signedInUserId].find(offers) ?? team[0]?.id ?? '';
		});
	});

	// Reading $form here would re-run this on every form update, such as leaving a field,
	// and put the service's price back over a typed one. The id only changes with the service.
	$effect(() => {
		const _serviceId = selectedServiceId;
		untrack(() => {
			if (selectedService) {
				overrideCost = (selectedService.cost / 100).toFixed(2);
				overrideDuration =
					durationUnit === 'mins'
						? String(selectedService.durationInMins)
						: String((selectedService.durationInMins / 60).toFixed(1));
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
		selectedLabel = '';
		labelError = false;
		overrideCost = '';
		overrideDuration = '';
		durationUnit = 'mins';
		bookingNotes = '';
		if (canBookForOthers) assigneeUserId = '';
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
		customStartTime = freeSlots.some((s) => s.startTime === slot.startTime) ? '' : slot.startTime;
		$form.startTime = slot.startTime;
		$form.endTime = slot.endTime;
	}

	// A typed-in time belongs to the day, service and team member it was typed for
	$effect(() => {
		void [dateString, selectedServiceId, assigneeUserId];
		untrack(() => {
			if (!customStartTime) return;
			customStartTime = '';
			$form.startTime = freeSlots[0]?.startTime ?? '';
			$form.endTime = freeSlots[0]?.endTime ?? '';
		});
	});

	$effect(() => {
		if (registerMutation.isSuccess) {
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-user'] });
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-customer'] });
			toast.success(m.bookings_created());
			open = false;
			resetForm();
			registerMutation.reset();
		}

		if (registerMutation.isError) {
			const error = registerMutation.error;
			const reasons = teamMemberUnavailableReasons(error);
			if (reasons) {
				unavailableReasons = reasons;
				overridePromptOpen = true;
				registerMutation.reset();
			} else if (axios.isAxiosError(error)) {
				toast.error(error?.response?.data?.message ?? m.bookings_create_failed());
			}
		}
	});

	$effect(() => {
		if (open && initialBookingDate) {
			bookingDate = initialBookingDate;
		}
	});

	$effect(() => {
		if (open && initialCustomer) {
			const customer = initialCustomer;
			untrack(() => {
				$form.customerId = customer.id;
				customerSearch = customer.name;
			});
		}
	});

	$effect(() => {
		if (open && services.length > 0 && untrack(() => bookingType) === 'service') {
			tick().then(() => {
				serviceSelectOpen = true;
			});
		}
	});

	// Pre-select the first free slot, and move off a slot that isn't free on the new date
	$effect(() => {
		const slots = freeSlots;
		untrack(() => {
			if (slots.some((s) => s.startTime === $form.startTime)) return;
			if (customStartTime && $form.startTime === customStartTime) return; // a typed-in time stays
			$form.startTime = slots[0]?.startTime ?? '';
			$form.endTime = slots[0]?.endTime ?? '';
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
			icon={CalendarPlus}
			title={m.bookings_new_title()}
			description={m.bookings_new_description()}
		/>

		<form method="POST" use:enhance class="flex min-h-0 flex-1 flex-col">
			<Tabs.Root bind:value={bookingType} class="flex min-h-0 w-full flex-1 flex-col gap-0">
				<div class="flex items-center justify-between gap-2 px-5 pt-3">
					<Tabs.List variant="line" class="justify-start px-0">
						<Tabs.Trigger value="service" class="cursor-pointer"
							>{m.bookings_service()}</Tabs.Trigger
						>
						<Tabs.Trigger value="class" class="cursor-pointer"
							>{m.class_sessions_tab()}</Tabs.Trigger
						>
					</Tabs.List>
					{#if bookingType === 'service'}
						<StatusPicker
							bind:value={selectedStatus}
							invalid={statusError}
							start={$form.startTime ? new Date($form.startTime) : null}
						/>
					{:else}
						<LabelPicker bind:value={selectedLabel} invalid={labelError} />
					{/if}
				</div>

				<!-- ── Services Tab ────────────────────────────────────────────── -->

				<Tabs.Content value="service" class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
					<FieldGroup class="gap-5">
						<Field>
							<FieldLabel class="flex items-center gap-1.5">
								<span
									class="inline-block size-3 shrink-0 rounded-full"
									style="background-color: {selectedService?.colorCode ||
										'var(--muted-foreground)'}"
								></span>
								{m.bookings_service()} <span class="text-destructive">*</span>
							</FieldLabel>
							<Select.Root type="single" bind:value={$form.serviceId} bind:open={serviceSelectOpen}>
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
							<Field>
								<FieldLabel class="flex items-center gap-1.5">
									<UserRound class="size-3.5" />
									{m.bookings_team_member()} <span class="text-destructive">*</span>
								</FieldLabel>
								{#if canBookForOthers}
									<Select.Root
										type="single"
										bind:value={assigneeUserId}
										disabled={serviceTeam.length === 0}
									>
										<Select.Trigger class="w-full" aria-invalid={noTeamMember ? true : undefined}>
											{teamMemberName(assigneeUserId) || m.bookings_select_team_member()}
										</Select.Trigger>
										<Select.Content>
											{#each serviceTeam as member (member.id)}
												<Select.Item value={member.id}
													>{member.firstName} {member.lastName}</Select.Item
												>
											{/each}
										</Select.Content>
									</Select.Root>
									{#if noTeamMember}
										<FieldError errors={[{ message: m.bookings_no_team_member() }]} />
									{/if}
								{:else}
									<Select.Root type="single" value={assigneeUserId} disabled>
										<Select.Trigger class="w-full">{teamMemberName(assigneeUserId)}</Select.Trigger>
									</Select.Root>
								{/if}
							</Field>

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

				<!-- ── Classes Tab ─────────────────────────────────────────────── -->
				<Tabs.Content
					value="class"
					class="min-h-0 flex-1 overflow-y-auto px-5 py-4"
					onkeydown={blockEnterSubmit}
				>
					<ClassSessionForm
						bind:this={classForm}
						mode="create"
						initial={initialClassSession}
						initialDate={initialBookingDate}
						onSubmit={onClassSessionSubmit}
					/>
				</Tabs.Content>
			</Tabs.Root>

			<div
				class="flex flex-col-reverse gap-2 border-t bg-muted/30 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
			>
				<p class="text-xs text-muted-foreground {pickerError ? '' : 'hidden sm:block'}">
					{#if pickerError}
						<span class="text-destructive">{pickerError}</span>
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
						disabled={registerMutation.isPending || registerClassSessionMutation.isPending}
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
							disabled={registerMutation.isPending || (!!selectedService && !assigneeUserId)}
						>
							{#if registerMutation.isPending}
								<LoaderCircle class="animate-spin" /> {m.bookings_creating()}
							{:else}
								<CalendarPlus /> {m.bookings_create()}
							{/if}
						</Button>
					{:else}
						<Button
							type="button"
							class="flex-1 sm:flex-none"
							onclick={() => {
								if (!selectedLabel.trim()) {
									labelError = true;
									return;
								}
								labelError = false;
								classForm?.submit();
							}}
							disabled={registerClassSessionMutation.isPending}
						>
							{#if registerClassSessionMutation.isPending}
								<LoaderCircle class="animate-spin" /> {m.bookings_creating()}
							{:else}
								<CalendarPlus /> {m.bookings_create()}
							{/if}
						</Button>
					{/if}
				</div>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>

<AvailabilityOverridePrompt
	bind:open={overridePromptOpen}
	reasons={unavailableReasons}
	onConfirm={bookAnyway}
/>
