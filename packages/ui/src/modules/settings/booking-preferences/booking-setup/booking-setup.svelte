<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import InfoCircle from '@tabler/icons-svelte/icons/info-circle';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import * as Select from '$lib/components/ui/select/index.js';
	import type { CustomContactField, CustomContactFieldType } from '@pikslots/shared';
	import {
		CUSTOM_FIELD_TYPES,
		customFieldType,
		customFieldsProblem,
		toCustomFieldPayload
	} from './custom-field-types';
	import CustomFieldOptions from './custom-field-options.svelte';
	import SortableCustomField from './sortable-custom-field.svelte';
	import { DragDropProvider, type DragDropEvents } from '@dnd-kit-svelte/svelte';
	import { isSortable } from '@dnd-kit-svelte/svelte/sortable';
	import { businessStore } from '../../../core/store/business.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessBookingSetup } from '../../../api/business/update.business.booking.setup.mutation';
	import type {
		BusinessUpdateBookingSetupInput,
		BusinessUpdateBookingSetupResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';

	const business = $derived(businessStore.selectedBusiness);

	// ── Sections ───────────────────────────────────────────────────
	let sections = $state([
		{
			label: m.prefs_section_book_appointment(),
			key: 'bookAppointmentSectionVisible',
			enabled: true
		},
		{ label: m.prefs_section_book_class(), key: 'bookClassSectionVisible', enabled: true },
		{ label: m.prefs_section_about(), key: 'aboutUsSectionVisible', enabled: true },
		{ label: m.prefs_section_team(), key: 'ourTeamSectionVisible', enabled: true },
		{ label: m.services_title(), key: 'servicesSectionVisible', enabled: true },
		{ label: m.services_classes(), key: 'classesSectionVisible', enabled: true }
	]);

	// ── Booking flow ───────────────────────────────────────────────
	let firstAvailable = $state(false);
	let skipTeamMembers = $state(false);
	let multipleServices = $state(false);
	let anyTeamMember = $state(false);
	let customerLogin = $state(false);
	let customerLoginRequired = $state(false);
	let accordionView = $state(false);
	let allowRescheduling = $state(false);
	let allowCancellations = $state(false);

	// ── Contact fields ─────────────────────────────────────────────
	let contactFields = $state([
		{ label: m.prefs_field_name(), enabled: true, required: true, locked: true },
		{ label: m.prefs_field_phone(), enabled: false, required: false, locked: false },
		{ label: m.prefs_field_email(), enabled: true, required: true, locked: true },
		{ label: m.prefs_field_address(), enabled: false, required: false, locked: false }
	]);

	// `key` only lives on this page: it keeps each row's state with its field while dragging.
	// The payload sent to the API is built field by field, so the key never reaches it.
	type CustomFieldRow = CustomContactField & { key: string };

	let nextFieldKey = 0;
	const newFieldKey = () => `custom-field-${nextFieldKey++}`;

	let customFields = $state<CustomFieldRow[]>([]);

	let editingFieldKey = $state<string | null>(null);

	$effect(() => {
		if (business) {
			const s = business.bookingSetup;
			const cf = business.bookingContactFields;

			sections = [
				{
					label: m.prefs_section_book_appointment(),
					key: 'bookAppointmentSectionVisible',
					enabled: s.bookAppointmentSectionVisible
				},
				{
					label: m.prefs_section_book_class(),
					key: 'bookClassSectionVisible',
					enabled: s.bookClassSectionVisible
				},
				{
					label: m.prefs_section_about(),
					key: 'aboutUsSectionVisible',
					enabled: s.aboutUsSectionVisible
				},
				{
					label: m.prefs_section_team(),
					key: 'ourTeamSectionVisible',
					enabled: s.ourTeamSectionVisible
				},
				{
					label: m.services_title(),
					key: 'servicesSectionVisible',
					enabled: s.servicesSectionVisible
				},
				{
					label: m.services_classes(),
					key: 'classesSectionVisible',
					enabled: s.classesSectionVisible
				}
			];

			firstAvailable = s.showFirstAvailable;
			skipTeamMembers = s.skipTeamSelection;
			multipleServices = s.allowToBookMultipleServices;
			anyTeamMember = s.bypassTeamMemberSelection;
			customerLogin = s.customerLoginEnabled;
			customerLoginRequired = s.customerLoginRequired;
			accordionView = s.accordionView;
			allowRescheduling = s.allowRescheduling;
			allowCancellations = s.allowCancellations;

			contactFields = [
				{
					label: m.prefs_field_name(),
					enabled: cf.name.enabled,
					required: cf.name.required,
					locked: true
				},
				{
					label: m.prefs_field_phone(),
					enabled: cf.phone.enabled,
					required: cf.phone.required,
					locked: false
				},
				{
					label: m.prefs_field_email(),
					enabled: cf.email.enabled,
					required: cf.email.required,
					locked: false
				},
				{
					label: m.prefs_field_address(),
					enabled: cf.address.enabled,
					required: cf.address.required,
					locked: false
				}
			];

			customFields = cf.customFields.map((f) => ({
				...f,
				options: f.options ? [...f.options] : undefined,
				key: newFieldKey()
			}));
		}
	});

	// Compared as sent to the API, so options kept on a field switched away from select don't count.
	const customFieldsChanged = $derived(
		!!business &&
			JSON.stringify(customFields.map(toCustomFieldPayload)) !==
				JSON.stringify(business.bookingContactFields.customFields.map(toCustomFieldPayload))
	);

	const customFieldsError = $derived(customFieldsProblem(customFields));

	const isDirty = $derived(
		!!business &&
			(sections[0].enabled !== business.bookingSetup.bookAppointmentSectionVisible ||
				sections[1].enabled !== business.bookingSetup.bookClassSectionVisible ||
				sections[2].enabled !== business.bookingSetup.aboutUsSectionVisible ||
				sections[3].enabled !== business.bookingSetup.ourTeamSectionVisible ||
				sections[4].enabled !== business.bookingSetup.servicesSectionVisible ||
				sections[5].enabled !== business.bookingSetup.classesSectionVisible ||
				firstAvailable !== business.bookingSetup.showFirstAvailable ||
				skipTeamMembers !== business.bookingSetup.skipTeamSelection ||
				multipleServices !== business.bookingSetup.allowToBookMultipleServices ||
				anyTeamMember !== business.bookingSetup.bypassTeamMemberSelection ||
				customerLogin !== business.bookingSetup.customerLoginEnabled ||
				customerLoginRequired !== business.bookingSetup.customerLoginRequired ||
				accordionView !== business.bookingSetup.accordionView ||
				allowRescheduling !== business.bookingSetup.allowRescheduling ||
				allowCancellations !== business.bookingSetup.allowCancellations ||
				contactFields[0].required !== business.bookingContactFields.name.required ||
				contactFields[1].enabled !== business.bookingContactFields.phone.enabled ||
				contactFields[1].required !== business.bookingContactFields.phone.required ||
				contactFields[2].enabled !== business.bookingContactFields.email.enabled ||
				contactFields[2].required !== business.bookingContactFields.email.required ||
				contactFields[3].enabled !== business.bookingContactFields.address.enabled ||
				contactFields[3].required !== business.bookingContactFields.address.required ||
				customFieldsChanged)
	);

	const updateMutation = createMutation<
		BusinessUpdateBookingSetupResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateBookingSetupInput
	>(() => ({
		mutationFn: updateBusinessBookingSetup
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.prefs_setup_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	function addCustomField() {
		customFields = [
			...customFields,
			{ label: '', enabled: true, required: false, type: 'text', key: newFieldKey() }
		];
	}

	function setFieldType(field: CustomContactField, type: CustomContactFieldType) {
		field.type = type;
		// Start a new select with one empty option to fill in.
		if (type === 'select' && !field.options?.length) field.options = [''];
	}

	function removeCustomField(key: string) {
		customFields = customFields.filter((f) => f.key !== key);
	}

	// The list order is the order the fields show on the booking form.
	const onFieldDragEnd: DragDropEvents['dragend'] = (event) => {
		if (event.canceled) return;
		const { source } = event.operation;
		if (!isSortable(source) || source.sortable.group !== 'custom-fields') return;
		const from = source.sortable.initialIndex;
		const to = source.sortable.index;
		if (from === to) return;
		const next = [...customFields];
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		customFields = next;
	};

	function handleSave() {
		if (!business || customFieldsError) return;
		updateMutation.mutate({
			id: business.id,
			bookAppointmentSectionVisible: sections[0].enabled,
			bookClassSectionVisible: sections[1].enabled,
			aboutUsSectionVisible: sections[2].enabled,
			ourTeamSectionVisible: sections[3].enabled,
			servicesSectionVisible: sections[4].enabled,
			classesSectionVisible: sections[5].enabled,
			showFirstAvailable: firstAvailable,
			skipTeamSelection: skipTeamMembers,
			allowToBookMultipleServices: multipleServices,
			bypassTeamMemberSelection: anyTeamMember,
			customerLoginEnabled: customerLogin,
			customerLoginRequired,
			hidePikslotsBranding: business.bookingSetup.hidePikslotsBranding,
			accordionView,
			allowRescheduling,
			allowCancellations,
			showBookNewButton: business.bookingSetup.showBookNewButton,
			nameEnabled: contactFields[0].enabled,
			nameRequired: contactFields[0].required,
			emailEnabled: contactFields[2].enabled,
			emailRequired: contactFields[2].required,
			phoneEnabled: contactFields[1].enabled,
			phoneRequired: contactFields[1].required,
			addressEnabled: contactFields[3].enabled,
			addressRequired: contactFields[3].required,
			customFields: customFields.map(toCustomFieldPayload)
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
			disabled={!isDirty || !!customFieldsError || updateMutation.isPending}
		>
			{updateMutation.isPending ? m.common_saving() : m.common_save()}
		</Button>
	</div>

	<div class="flex w-full max-w-3xl flex-col gap-6 px-4 py-4 sm:px-6">
		<!-- Booking setup heading -->
		<h2 class="text-sm font-semibold">{m.prefs_setup_title()}</h2>

		<!-- Sections -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-medium">{m.prefs_sections()}</span>
				<span class="text-xs text-muted-foreground">{m.prefs_sections_hint()}</span>
			</div>
			<div class="flex flex-col gap-2.5">
				{#if business === null}
					{#each Array(6) as _, i (i)}
						<div class="flex items-center gap-3">
							<Skeleton class="h-5 w-9 rounded-full" />
							<Skeleton class="h-3.5 w-28 rounded" />
						</div>
					{/each}
				{:else}
					{#each sections as section (section.label)}
						<div class="flex items-center gap-3">
							<Switch bind:checked={section.enabled} />
							<span class="text-xs">{section.label}</span>
						</div>
					{/each}
				{/if}
			</div>
		</div>

		<!-- Booking flow -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-medium">{m.prefs_flow()}</span>
				<span class="text-xs text-muted-foreground">{m.prefs_flow_hint()}</span>
			</div>

			<div class="flex flex-col gap-2.5">
				{#if business === null}
					{#each Array(5) as _, i (i)}
						<div class="flex items-center gap-3">
							<Skeleton class="h-5 w-9 rounded-full" />
							<Skeleton class="h-3.5 w-36 rounded" />
						</div>
					{/each}
				{:else}
					<!-- First available appointment
					<!-- <div class="flex items-center gap-3">
						<Switch bind:checked={firstAvailable} />
						<span class="text-xs">{m.prefs_first_available()}</span>
						<InfoCircle size={14} class="text-muted-foreground" />
					</div> -->

					<!-- Skip team members -->
					<div class="flex items-center gap-3">
						<Switch bind:checked={skipTeamMembers} />
						<span class="text-xs">{m.prefs_skip_team()}</span>
						<div class="group relative">
							<InfoCircle size={14} class="cursor-help text-muted-foreground" />

							<div
								class="absolute bottom-full left-1/2 z-50 mt-2
                   hidden w-48 -translate-x-1/2
                   rounded-md bg-popover px-3 py-2
                   text-xs text-popover-foreground
                   shadow-md group-hover:block"
							>
								{m.prefs_tip_skip_team()}
							</div>
						</div>
					</div>

					<!-- Provide multiple services -->
					<!-- <div class="flex items-center gap-3">
						<Switch bind:checked={multipleServices} />
						<span class="text-xs">{m.prefs_multiple_services()}</span>
						<InfoCircle size={14} class="text-muted-foreground" />
					</div> -->

					<!-- Any team member -->
					<div class="flex items-center gap-3">
						<Switch bind:checked={anyTeamMember} />
						<span class="text-xs">{m.prefs_any_member()}</span>
						<div class="group relative">
							<InfoCircle size={14} class="cursor-help text-muted-foreground" />

							<div
								class="absolute bottom-full left-1/2 z-50 mt-2
					   hidden w-48 -translate-x-1/2
					   rounded-md bg-popover px-3 py-2
					   text-xs text-popover-foreground
					   shadow-md group-hover:block"
							>
								{m.prefs_tip_any_member()}
							</div>
						</div>
					</div>

					<!-- Customer login + Required -->
					<!-- <div class="flex items-center gap-3">
						<Switch bind:checked={customerLogin} />
						<span class="text-xs">{m.prefs_customer_login()}</span>
						<InfoCircle size={14} class="text-muted-foreground" />
						<div class="ml-auto flex items-center gap-2">
							<span class="text-xs text-muted-foreground">{m.prefs_required()}</span>
							<Switch bind:checked={customerLoginRequired} disabled={!customerLogin} />
						</div>
					</div> -->

					<!-- Accordion view -->
					<div class="flex items-center gap-3">
						<Switch bind:checked={accordionView} />
						<span class="text-xs">{m.prefs_accordion()}</span>
						<div class="group relative">
							<InfoCircle size={14} class="cursor-help text-muted-foreground" />

							<div
								class="absolute bottom-full left-1/2 z-50 mt-2
					   hidden w-48 -translate-x-1/2
					   rounded-md bg-popover px-3 py-2
					   text-xs text-popover-foreground
					   shadow-md group-hover:block"
							>
								{m.prefs_tip_accordion()}
							</div>
						</div>
					</div>

					<!-- Allow online rescheduling -->
					<div class="flex items-center gap-3">
						<Switch bind:checked={allowRescheduling} />
						<span class="text-xs">{m.prefs_allow_reschedule()}</span>
						<div class="group relative">
							<InfoCircle size={14} class="cursor-help text-muted-foreground" />

							<div
								class="absolute bottom-full left-1/2 z-50 mt-2
					   hidden w-48 -translate-x-1/2
					   rounded-md bg-popover px-3 py-2
					   text-xs text-popover-foreground
					   shadow-md group-hover:block"
							>
								{m.prefs_tip_reschedule()}
							</div>
						</div>
					</div>

					<!-- Allow online cancellations -->
					<div class="flex items-center gap-3">
						<Switch bind:checked={allowCancellations} />
						<span class="text-xs">{m.prefs_allow_cancel()}</span>
						<div class="group relative">
							<InfoCircle size={14} class="cursor-help text-muted-foreground" />

							<div
								class="absolute bottom-full left-1/2 z-50 mt-2
					   hidden w-48 -translate-x-1/2
					   rounded-md bg-popover px-3 py-2
					   text-xs text-popover-foreground
					   shadow-md group-hover:block"
							>
								{m.prefs_tip_cancel()}
							</div>
						</div>
					</div>
				{/if}
			</div>
		</div>

		<!-- Contact fields -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-medium">{m.prefs_contact_fields()}</span>
				<span class="text-xs text-muted-foreground">{m.prefs_contact_fields_hint()}</span>
			</div>

			<div class="flex flex-col gap-2.5">
				{#if business === null}
					{#each Array(4) as _, i (i)}
						<div class="flex items-center gap-3">
							<Skeleton class="h-5 w-9 rounded-full" />
							<Skeleton class="h-3.5 w-20 rounded" />
							<div class="ml-auto flex items-center gap-2">
								<Skeleton class="h-3.5 w-14 rounded" />
								<Skeleton class="h-5 w-9 rounded-full" />
							</div>
						</div>
					{/each}
				{:else}
					{#each contactFields as field (field.label)}
						<div class="flex items-center gap-3">
							<Switch bind:checked={field.enabled} disabled={field.locked} />
							<span class="text-xs {field.locked ? 'text-muted-foreground' : ''}"
								>{field.label}</span
							>
							<div class="mr-9 ml-auto flex items-center gap-2">
								<span class="text-xs text-muted-foreground">{m.prefs_required()}</span>
								<Switch
									bind:checked={field.required}
									disabled={!field.enabled || field.locked}
									class={!field.enabled || field.locked ? 'opacity-40' : ''}
								/>
							</div>
						</div>
					{/each}

					<DragDropProvider onDragEnd={onFieldDragEnd}>
						{#each customFields as field, i (field.key)}
							{@const selectedType = customFieldType(field.type)}
							<SortableCustomField id={field.key} index={i}>
								<div class="flex flex-wrap items-center gap-3">
									<Switch bind:checked={field.enabled} />
									<div class="w-48">
										{#if editingFieldKey === field.key}
											<Input
												type="text"
												bind:value={field.label}
												placeholder={m.prefs_field_label_placeholder()}
												class="h-8 w-48 text-xs"
												onblur={() => (editingFieldKey = null)}
												onkeydown={(e) => {
													if (e.key === 'Enter') editingFieldKey = null;
												}}
											/>
										{:else}
											<button
												type="button"
												class="max-w-48 cursor-pointer truncate text-left text-xs"
												onclick={() => (editingFieldKey = field.key)}
											>
												{field.label || m.prefs_field_placeholder()}
											</button>
										{/if}
									</div>
									<Select.Root
										type="single"
										value={field.type}
										onValueChange={(value) => setFieldType(field, value as CustomContactFieldType)}
									>
										<Select.Trigger class="h-8 w-44 text-xs" aria-label={m.prefs_field_type()}>
											<span class="flex items-center gap-2">
												<selectedType.icon size={14} class="text-muted-foreground" />
												{selectedType.label()}
											</span>
										</Select.Trigger>
										<Select.Content>
											{#each CUSTOM_FIELD_TYPES as t (t.value)}
												<Select.Item value={t.value} label={t.label()} class="text-xs">
													<span class="flex items-center gap-2">
														<t.icon size={14} class="text-muted-foreground" />
														{t.label()}
													</span>
												</Select.Item>
											{/each}
										</Select.Content>
									</Select.Root>
									<div class="ml-auto flex items-center gap-2">
										<span class="text-xs text-muted-foreground">{m.prefs_required()}</span>
										<Switch
											bind:checked={field.required}
											disabled={!field.enabled}
											class={!field.enabled ? 'opacity-40' : ''}
										/>
										<Button
											variant="ghost"
											size="icon"
											class="h-7 w-7 text-muted-foreground hover:text-destructive "
											onclick={() => removeCustomField(field.key)}
											aria-label={m.prefs_remove_field()}
										>
											<Trash size={14} />
										</Button>
									</div>
								</div>
								{#if field.type === 'select'}
									<CustomFieldOptions
										bind:options={() => field.options ?? [], (v) => (field.options = v)}
										group={field.key}
									/>
								{/if}
							</SortableCustomField>
						{/each}
					</DragDropProvider>
				{/if}
			</div>

			{#if business !== null && customFieldsError}
				<p class="text-xs text-destructive">{customFieldsError}</p>
			{/if}

			<Button
				variant="ghost"
				class="w-fit gap-1.5 px-0 text-xs font-medium"
				onclick={addCustomField}
			>
				<Plus size={14} />
				{m.prefs_add_field()}
			</Button>
		</div>
	</div>
</div>
