<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import ArrowLeft from '@tabler/icons-svelte/icons/arrow-left';
	import X from '@tabler/icons-svelte/icons/x';
	import SelectServiceStep from './steps/select-service-step.svelte';
	import SelectTeamMemberStep from './steps/select-team-member-step.svelte';
	import SelectDatetimeStep from './steps/select-datetime-step.svelte';
	import ContactDetailsStep from './steps/contact-details-step.svelte';
	import ConfirmationStep from './steps/confirmation-step.svelte';
	import UngroupedSerivice from './steps/select-ungrouped-service.svelte';
	import { resolveTeamStep } from './resolve-team-step';
	import type { BookingFlowState } from './booking-flow-state.svelte';
	import type {
		PublicBusiness,
		PublicService,
		PublicServiceGroup,
		PublicSlot,
		PublicTeamMember
	} from '../types';
	import BookingSummaryCard from './booking-summary-card.svelte';
	import type { PublicBookingContact } from '@pikslots/shared';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { registerPublicBookingMutationOptions } from '../../api/public-booking-page/register.public.booking.mutation';
	import { publicPaymentOptionsQueryOptions } from '../../api/payment-settings/public.payment.settings';
	import { revenueOf, track } from '../utils/analytics';
	import PaymentStep from '../payment/payment-step.svelte';
	import PaymentResult from '../payment/payment-result.svelte';
	import { brandButtonRadius, brandContrastText } from '../utils/brand';

	let {
		flow,
		business,
		serviceGroups,
		ungroupedService,
		teamMembers,
		onClose
	}: {
		flow: BookingFlowState;
		business: PublicBusiness;
		serviceGroups: PublicServiceGroup[];
		ungroupedService: PublicService[];
		teamMembers: PublicTeamMember[];
		onClose: () => void;
	} = $props();

	const queryClient = useQueryClient();
	const registerMutation = createMutation(() => registerPublicBookingMutationOptions());

	const paymentOptionsQuery = createQuery(() => publicPaymentOptionsQueryOptions(business.slug));
	const paymentOptions = $derived(paymentOptionsQuery.data ?? null);
	const brandColor = $derived(business.brandApperanceDetails.brandColor);
	const brandButtonStyle = $derived(
		`background-color: ${brandColor}; color: ${brandContrastText(brandColor)}; border-radius: ${brandButtonRadius(business.brandApperanceDetails.brandButtonShape)}`
	);
	/** Once the booking exists, Back would book it again, so the payment steps only close. */
	const canGoBack = $derived(
		flow.step !== 'confirmation' && flow.step !== 'payment' && flow.step !== 'payment-result'
	);

	const teamStep = $derived(resolveTeamStep(business, teamMembers, flow.selectedService));

	// Both entry points (picking a service directly, or picking a team member
	// first) route through the 'team-member' step — auto-advance past it here
	// whenever it isn't actually needed, so the logic lives in one place.
	$effect(() => {
		if (flow.step === 'team-member' && teamStep.skip) {
			if (!flow.selectedTeamMember) flow.selectedTeamMember = teamStep.defaultMember;
			flow.advance('datetime');
		}
	});

	/** filter team member services */
	const filterServiceGroups = $derived(
		flow.selectedTeamMember?.serviceIds && flow.selectedTeamMember.serviceIds.length > 0
			? handleTeamMemberServices(flow.selectedTeamMember.serviceIds, serviceGroups)
			: serviceGroups
	);

	/** filter ungroupedServices */
	const filterUngroupedServices = $derived(
		flow.selectedTeamMember?.serviceIds && flow.selectedTeamMember.serviceIds.length > 0
			? ungroupedService.filter((service) =>
					flow.selectedTeamMember!.serviceIds!.includes(service.id)
				)
			: ungroupedService
	);

	/**
	 * filter unrealted team member with selected service
	 */
	const filterTeamMember = $derived(
		flow.selectedService && flow.selectedService.id
			? teamMembers.filter((member) => member.serviceIds?.includes(flow.selectedService!.id))
			: null
	);

	const selectedMemberName = $derived(
		flow.selectedTeamMember
			? `${flow.selectedTeamMember.name.firstName} ${flow.selectedTeamMember.name.lastName}`
			: ''
	);

	const memberHasNoServices = $derived(
		!!flow.selectedTeamMember && !flow.selectedTeamMember?.serviceIds?.length
	);

	function handleServiceSelected(service: PublicService) {
		track('service_selected', { service: service.title });
		flow.selectedService = service;
		flow.goTo(flow.selectedTeamMember ? 'datetime' : 'team-member');
	}

	function handleTeamMemberSelected(member: PublicTeamMember | null) {
		track('team_member_selected', { choice: member === null ? 'any' : 'specific' });
		if (member !== null) {
			flow.selectedTeamMember = member;
			flow.goTo('member-service');
		} else {
			let defaultNumber = Math.floor(Math.random() * teamMembers.length - 1) + 1;
			flow.selectedTeamMember = teamMembers[defaultNumber];
			flow.goTo('datetime');
		}
	}

	/** parse user (team member) services */
	function handleTeamMemberServices(
		serviceIds: string[],
		allServices: PublicServiceGroup[]
	): PublicServiceGroup[] {
		if (!serviceIds || serviceIds.length === 0) return [];
		return allServices
			.map((group) => ({
				...group,
				services: group.services.filter((service) => serviceIds.includes(service.id))
			}))
			.filter((group) => group.services.length > 0);
	}

	function handleDatetimeSelected(date: string, slot: PublicSlot) {
		flow.selectedDate = date;
		flow.selectedSlot = slot;
		track('time_selected', { service: flow.selectedService?.title ?? '' });
		flow.goTo('contact');
	}

	async function submitBooking(
		contact: PublicBookingContact,
		termsAccepted?: boolean
	): Promise<string> {
		const service = flow.selectedService!;
		const slot = flow.selectedSlot!;
		let result;
		try {
			result = await registerMutation.mutateAsync({
				businessId: business.id,
				serviceId: service.id,
				userId: flow.selectedTeamMember!.id,
				bookingDate: flow.selectedDate!,
				bookingStartTime: slot.startTime,
				bookingEndTime: slot.endTime,
				contact,
				termsAccepted,
				payNow:
					paymentOptions?.enabled && paymentOptions.requirement === 'optional'
						? flow.payNow
						: undefined
			});
		} catch (error) {
			track('booking_failed', { service: service.title });
			throw error;
		}
		track('booking_completed', {
			service: service.title,
			...revenueOf(service.cost, business.locationDetails.currency)
		});
		await queryClient.invalidateQueries({ queryKey: ['booking-page-details'] });
		flow.payment = result.payment ?? null;
		return result.bookingId;
	}

	function handleContactSubmit(bookingReference: string) {
		flow.bookingReference = bookingReference;
		flow.goTo(flow.payment ? 'payment' : 'confirmation');
	}

	function handlePaymentFinished(transactionId: string) {
		if (flow.payment) flow.payment = { ...flow.payment, transactionId };
		flow.advance('payment-result');
	}

	function handleBack() {
		if (!flow.back()) onClose();
	}

	function handleBookAnother() {
		onClose();
	}
</script>

<div class="flex flex-col gap-6">
	<div class="flex items-center justify-between">
		{#if canGoBack}
			<button
				type="button"
				onclick={handleBack}
				class="flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
			>
				<ArrowLeft size={16} />
				{m.common_back()}
			</button>
		{:else}
			<span></span>
		{/if}
		{#if flow.step !== 'confirmation'}
			<button
				type="button"
				onclick={onClose}
				class="cursor-pointer text-muted-foreground hover:text-foreground"
			>
				<X size={18} />
			</button>
		{/if}
	</div>

	{#if flow.step === 'service' || flow.step === 'member-service'}
		{#if serviceGroups && serviceGroups.length > 0 && !memberHasNoServices}
			<SelectServiceStep
				serviceGroups={flow.selectedTeamMember ? filterServiceGroups : serviceGroups}
				label={business.bookingLabelOverrides.service}
				currency={business.locationDetails.currency}
				showPrices={business.bookingCustomization.showServiceAndClassPrices}
				showDuration={business.bookingCustomization.showServiceAndClassDuration}
				unavailable={!business.bookingSetup.bookAppointmentSectionVisible}
				onSelect={handleServiceSelected}
			/>
		{:else if ungroupedService && ungroupedService.length > 0 && !memberHasNoServices}
			<UngroupedSerivice
				services={flow.selectedTeamMember ? filterUngroupedServices : ungroupedService}
				label={business.bookingLabelOverrides.service}
				currency={business.locationDetails.currency}
				showPrices={business.bookingCustomization.showServiceAndClassPrices}
				showDuration={business.bookingCustomization.showServiceAndClassDuration}
				unavailable={!business.bookingSetup.bookAppointmentSectionVisible}
				onSelect={handleServiceSelected}
			/>
		{:else if memberHasNoServices}
			<SelectServiceStep
				serviceGroups={[]}
				label={business.bookingLabelOverrides.service}
				currency={business.locationDetails.currency}
				showPrices={business.bookingCustomization.showServiceAndClassPrices}
				showDuration={business.bookingCustomization.showServiceAndClassDuration}
				unavailable={!business.bookingSetup.bookAppointmentSectionVisible}
				memberHasNoServices
				memberName={selectedMemberName}
				onSelect={handleServiceSelected}
			/>
		{/if}
	{:else if flow.step === 'team-member'}
		<SelectTeamMemberStep
			teamMembers={filterTeamMember ? filterTeamMember : teamMembers}
			{business}
			label={business.bookingLabelOverrides.teamMember}
			unavailable={!business.bookingSetup.bookAppointmentSectionVisible}
			onSelect={handleTeamMemberSelected}
		/>
	{:else if flow.step === 'datetime' && flow.selectedService}
		<SelectDatetimeStep
			durationInMins={flow.selectedService.durationInMins}
			bufferTimeInMins={flow.selectedService.bufferTimeInMins}
			businessHours={business.businessHours}
			timeZone={business.locationDetails.timeZone}
			serviceId={flow.selectedService.id}
			userId={flow.selectedTeamMember?.id ?? 'admin123'}
			{business}
			onSelect={handleDatetimeSelected}
		/>
	{:else if flow.step === 'contact' && flow.selectedService && flow.selectedSlot && flow.selectedDate && flow.selectedTeamMember}
		{@const service = flow.selectedService}
		{@const selectedSlot = flow.selectedSlot}
		{@const teamMember = flow.selectedTeamMember}
		<ContactDetailsStep
			contact={flow.contact}
			{business}
			fields={business.bookingContactFields}
			onSubmit={handleContactSubmit}
			brandColor={business.brandApperanceDetails.brandColor}
			buttonShape={business.brandApperanceDetails.brandButtonShape}
			submit={submitBooking}
			payment={paymentOptions ? { options: paymentOptions, price: service.cost / 100 } : null}
			bind:payNow={flow.payNow}
		>
			{#snippet summary()}
				<BookingSummaryCard {business} {service} timeSlot={selectedSlot} {teamMember} />
			{/snippet}
		</ContactDetailsStep>
	{:else if flow.step === 'payment' && flow.payment}
		<PaymentStep
			checkout={flow.payment}
			{brandColor}
			onCheckoutChange={(next) => (flow.payment = next)}
			onFinished={handlePaymentFinished}
		/>
	{:else if flow.step === 'payment-result' && flow.payment}
		<PaymentResult
			transactionId={flow.payment.transactionId}
			{brandColor}
			buttonStyle={brandButtonStyle}
			onDone={handleBookAnother}
		>
			{#snippet paid()}
				{#if flow.selectedService && flow.selectedSlot && flow.bookingReference}
					<ConfirmationStep
						service={flow.selectedService}
						teamMember={flow.selectedTeamMember}
						slot={flow.selectedSlot}
						timeZone={business.locationDetails.timeZone}
						bookingReference={flow.bookingReference}
						showBookAnotherAppointmentButton={business.bookingCustomization
							.showBookAnotherAppointmentButton}
						{business}
						onBookAnother={handleBookAnother}
					/>
				{/if}
			{/snippet}
		</PaymentResult>
	{:else if flow.step === 'confirmation' && flow.selectedService && flow.selectedSlot && flow.bookingReference}
		<ConfirmationStep
			service={flow.selectedService}
			teamMember={flow.selectedTeamMember}
			slot={flow.selectedSlot}
			timeZone={business.locationDetails.timeZone}
			bookingReference={flow.bookingReference}
			showBookAnotherAppointmentButton={business.bookingCustomization
				.showBookAnotherAppointmentButton}
			{business}
			onBookAnother={handleBookAnother}
		/>
	{/if}
</div>
