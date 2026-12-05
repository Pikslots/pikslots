<script lang="ts">
	import PublicNav, { type PublicTabId } from './header/public-nav.svelte';
	import Banner from './header/banner.svelte';
	import BusinessInfoCard from './sidebar/business-info-card.svelte';
	import ServicesSection from './sections/services-section.svelte';
	import TeamSection from './sections/team-section.svelte';
	import GallerySection from './sections/gallery-section.svelte';
	import GalleryLightbox from './sections/gallery-lightbox.svelte';
	import ReviewsSection from './sections/reviews-section.svelte';
	import BookingFlow from './booking-flow/booking-flow.svelte';
	import { createBookingFlowState } from './booking-flow/booking-flow-state.svelte';
	import type { PublicService, PublicServiceGroup, PublicTeamMember } from './types';
	import { createQuery } from '@tanstack/svelte-query';
	import { getBookingPageDetailsQueryOptions } from '../api/public-booking-page/get.booking.page.details.by.business.query';
	import UngroupedServicesSection from './sections/ungrouped-service-section.svelte';
	import BookingPageWrapper from './booking-theme-wrapper.svelte';
	import Button from '$lib/components/ui/button/button.svelte';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import FileText from '@tabler/icons-svelte/icons/file-text';
	import Card from '$lib/components/ui/card/card.svelte';
	import CardHeader from '$lib/components/ui/card/card-header.svelte';
	import CardTitle from '$lib/components/ui/card/card-title.svelte';
	import CardContent from '$lib/components/ui/card/card-content.svelte';
	import { ShieldAlert, LoaderCircle } from '@lucide/svelte';
	import { brandButtonRadius, brandContrastText } from './utils/brand';
	import { galleryOrDefault } from '$lib/brand/default-business-images';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { slug, username }: { slug: string; username?: string } = $props();

	const flow = createBookingFlowState();

	let view = $state<'browse' | 'booking'>('browse');
	let activeTab = $state<PublicTabId>('services');
	let galleryLightboxOpen = $state(false);
	let policyDismissed = $state(false);
	let policyDialogOpen = $state(false);
	let memberServiceGroups = $state<PublicServiceGroup[] | null>(null);
	let memberUngroupedServices = $state<PublicService[] | null>(null);

	//______query____________________________
	const bookingPageDetailsQuery = createQuery(() => ({
		...getBookingPageDetailsQueryOptions(slug),
		enabled: !!slug
	}));

	//_____derived____________________________

	const business = $derived(bookingPageDetailsQuery.data?.business);
	const galleryPhotos = $derived(
		galleryOrDefault(bookingPageDetailsQuery.data?.business.brandApperanceDetails.gallaryPhotosUrls)
	);
	const ungroupedServices = $derived(bookingPageDetailsQuery.data?.services.services ?? []);
	const serviceGroups = $derived(bookingPageDetailsQuery.data?.services.groups ?? []);
	let allServiceGroups = $derived(
		ungroupedServices.length > 0
			? [...serviceGroups, { id: 'ungrouped', name: 'OTHER', services: ungroupedServices }]
			: serviceGroups
	);
	const teamMembers = $derived(bookingPageDetailsQuery.data?.teamMembers ?? []);
	/** Team member addressed by the `/{username}` booking link, if any. */
	const linkedTeamMember = $derived(
		username
			? teamMembers.find((member) => member.username.toLowerCase() === username.toLowerCase())
			: undefined
	);
	const linkedTeamMemberNotFound = $derived(
		!!username && bookingPageDetailsQuery.isSuccess && !linkedTeamMember
	);
	/** Username whose flow is currently open — non-reactive so the URL sync effect can't loop. */
	let activeUsername: string | null = null;
	const showTeamSection = $derived(
		business?.bookingSetup.skipTeamSelection
			? !business.bookingSetup.skipTeamSelection
			: business?.bookingSetup.ourTeamSectionVisible
	);

	let policy = $derived(
		!!(
			business?.bookingPolicies.showPolicyOnBookingPage &&
			business.bookingPolicies.bookingPolicyText &&
			!policyDismissed
		)
	);

	const tabs = $derived(
		(
			[
				{
					id: 'services',
					label: business?.bookingLabelOverrides.service || 'Services',
					visible: business?.bookingSetup.servicesSectionVisible ?? false
				},
				{
					id: 'team',
					label: business?.bookingLabelOverrides.teamMember || 'Team',
					visible: business?.bookingSetup.ourTeamSectionVisible ?? false
				},
				{ id: 'gallery', label: 'Gallery', visible: galleryPhotos.length > 0 },
				{ id: 'reviews', label: 'Reviews', visible: true }
			] satisfies { id: PublicTabId; label: string; visible: boolean }[]
		).filter((tab) => tab.visible)
	);

	// The `/{username}` URL is the source of truth for the team member flow: landing on it
	// (or clicking a member, which navigates there) opens the flow, and leaving it — closing
	// the flow or browser Back — returns to the browse view.
	$effect(() => {
		if (!bookingPageDetailsQuery.isSuccess) return;
		const member = linkedTeamMember;
		const memberUsername = member?.username ?? null;
		if (memberUsername === activeUsername) return;
		activeUsername = memberUsername;
		if (member) startTeamMemberFlow(member);
		else if (!username) resetToBrowse();
	});

	function handleNavSelect(tab: PublicTabId) {
		activeTab = tab;
		view = 'browse';
		requestAnimationFrame(() => {
			document
				.getElementById(`section-${tab}`)
				?.scrollIntoView({ behavior: 'smooth', block: 'start' });
		});
	}

	function handleSelectService(service: PublicService) {
		memberServiceGroups = null;
		memberUngroupedServices = null;
		flow.startWithService(service);
		view = 'booking';
	}

	function handleSelectTeamMember(member: PublicTeamMember) {
		goto(resolve('/[[username]]', { username: member.username }));
	}

	function startTeamMemberFlow(member: PublicTeamMember) {
		if (member.serviceIds && member.serviceIds.length > 0) {
			memberServiceGroups = handleTeamMemberServices(member.serviceIds, allServiceGroups);
			memberUngroupedServices = ungroupedServices.filter((service) =>
				member.serviceIds!.includes(service.id)
			);
		} else {
			memberServiceGroups = null;
			memberUngroupedServices = null;
		}
		flow.startWithTeamMember(member);
		view = 'booking';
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

	function handleBook() {
		memberServiceGroups = null;
		memberUngroupedServices = null;
		flow.startBlank();
		view = 'booking';
	}

	function handleCloseBooking() {
		resetToBrowse();
		// Leaving a team member's flow lands on the business page, so drop the username from the URL.
		if (username) goto(resolve('/'));
	}

	function resetToBrowse() {
		flow.reset();
		memberServiceGroups = null;
		memberUngroupedServices = null;
		view = 'browse';
	}
</script>

{#if bookingPageDetailsQuery.isPending}
	<div class="flex min-h-screen items-center justify-center">
		<LoaderCircle class="h-8 w-8 animate-spin text-muted-foreground" />
	</div>
{:else if bookingPageDetailsQuery.isError || linkedTeamMemberNotFound}
	<div class="flex min-h-screen items-center justify-center px-4">
		<Card class="w-full max-w-md rounded-2xl border-slate-200/60 shadow-xl">
			<CardHeader class="text-center">
				<CardTitle class="text-2xl">404 - Page Not Found</CardTitle>
			</CardHeader>
			<CardContent>
				<div class="space-y-4 py-6 text-center">
					<div
						class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10"
					>
						<ShieldAlert class="h-8 w-8 text-destructive" />
					</div>
					<div>
						<h3 class="text-xl font-semibold">Oops</h3>
						<p class="mt-1 text-sm text-muted-foreground">
							Page is not found. Please try again or ensure the URL is correct! '
						</p>
					</div>
				</div>
			</CardContent>
		</Card>
	</div>
{:else if business}
	<BookingPageWrapper {business}>
		{#if view === 'browse'}
			<PublicNav {activeTab} {tabs} onSelect={handleNavSelect} />
		{/if}
		{#if business}
			<Banner {business} />
		{/if}
		<div
			class="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-6 lg:flex-row lg:gap-8 lg:px-6 lg:py-8"
		>
			{#if view === 'booking'}
				{#if business && serviceGroups && teamMembers}
					<div class="mx-auto w-full max-w-2xl">
						<BookingFlow
							{flow}
							{business}
							serviceGroups={memberServiceGroups ?? allServiceGroups}
							ungroupedService={memberUngroupedServices ?? ungroupedServices}
							{teamMembers}
							onClose={handleCloseBooking}
						/>
					</div>
				{/if}
			{:else}
				<div class="flex min-w-0 flex-1 flex-col gap-8">
					{#if policy}
						<div class="mb-6 flex flex-col gap-2 rounded-2xl border bg-card p-5 shadow-sm">
							<p class="text-lg font-bold">Our Booking Policy</p>
							<p class="text-sm leading-relaxed text-muted-foreground">
								{business.bookingPolicies.bookingPolicyText}
							</p>

							<div class="flex justify-end pt-2">
								<Button
									class="h-10 w-fit rounded-(--brand-radius) bg-(--brand) px-6 text-sm font-semibold text-(--brand-foreground) hover:bg-(--brand) hover:opacity-90"
									onclick={() => (policyDismissed = true)}>Okay</Button
								>
							</div>
						</div>
					{/if}
					{#if !business.bookingSetup.bookAppointmentSectionVisible}
						<div
							class="mb-6 rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-500"
						>
							Online Booking isn't available at the moment - please try again later.
						</div>
					{:else}
						{#if business && business.bookingSetup.servicesSectionVisible && serviceGroups.length > 0}
							<section id="section-services">
								<ServicesSection
									serviceGroups={allServiceGroups}
									label={business.bookingLabelOverrides.service}
									currency={business.locationDetails.currency}
									showPrices={business.bookingCustomization.showServiceAndClassPrices}
									showDuration={business.bookingCustomization.showServiceAndClassDuration}
									accordionView={business.bookingSetup.accordionView}
									onSelectService={handleSelectService}
								/>
							</section>
						{/if}

						{#if business && business.bookingSetup.servicesSectionVisible && serviceGroups.length == 0 && ungroupedServices}
							<section id="section-services">
								<UngroupedServicesSection
									services={ungroupedServices}
									label={business.bookingLabelOverrides.service}
									currency={business.locationDetails.currency}
									showPrices={business.bookingCustomization.showServiceAndClassPrices}
									showDuration={business.bookingCustomization.showServiceAndClassDuration}
									onSelectService={handleSelectService}
								/>
							</section>
						{/if}
					{/if}

					{#if !!business && showTeamSection}
						<section id="section-team">
							<TeamSection
								{teamMembers}
								label={business.bookingLabelOverrides.teamMember}
								onSelectTeamMember={handleSelectTeamMember}
							/>
						</section>
					{/if}

					{#if business}
						<div class="flex flex-col gap-2 border-t pt-5">
							<span class="text-xs font-semibold text-muted-foreground">Good to know</span>
							<button
								type="button"
								onclick={() => (policyDialogOpen = true)}
								class="flex w-fit cursor-pointer items-center gap-2 text-sm underline underline-offset-2 hover:text-muted-foreground"
							>
								<FileText size={16} />
								Booking policy
							</button>
						</div>
					{/if}

					<section id="section-gallery">
						<GallerySection
							photos={galleryPhotos}
							onShowAllPhotos={() => (galleryLightboxOpen = true)}
						/>
					</section>

					<section id="section-reviews">
						<ReviewsSection />
					</section>
				</div>
				{#if business}
					<aside class="order-first w-full shrink-0 lg:order-last lg:w-80">
						<div class="lg:sticky lg:top-20">
							<BusinessInfoCard {business} onBook={handleBook} />
						</div>
					</aside>
				{/if}
			{/if}
		</div>
	</BookingPageWrapper>
{/if}

<GalleryLightbox bind:open={galleryLightboxOpen} photos={galleryPhotos} />

{#if business}
	<Dialog.Root bind:open={policyDialogOpen}>
		<Dialog.Content
			class="
			duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0
			data-[state=closed]:zoom-out-95
			data-[state=open]:animate-in
			data-[state=open]:fade-in-0
			data-[state=open]:zoom-in-95
			sm:max-w-lg
			md:max-w-xl
			lg:max-w-xl
		"
		>
			<Dialog.Header>
				<Dialog.Title class="text-lg font-bold dark:text-white">Our Booking policy</Dialog.Title>
			</Dialog.Header>
			<p class="text-sm text-muted-foreground">{business.bookingPolicies.bookingPolicyText}</p>
			<p class="rounded-xl border bg-muted p-4 text-sm leading-relaxed">
				Cancellation policy You can cancel or reschedule
				{business.bookingPolicies.cancellationPolicy?.unit
					? `${business.bookingPolicies.cancellationPolicy?.value == 0 ? '' : business.bookingPolicies.cancellationPolicy?.value} ${business.bookingPolicies.cancellationPolicy?.unit}`
					: 'anytime'}
				before the appointment time.
			</p>

			<div class="flex justify-end">
				<!-- Dialog is portalled outside the theme wrapper, so brand vars are set inline -->
				<Button
					class="h-10 w-fit px-6 text-sm font-semibold hover:opacity-90"
					style="background-color: {business.brandApperanceDetails
						.brandColor}; color: {brandContrastText(
						business.brandApperanceDetails.brandColor
					)}; border-radius: {brandButtonRadius(business.brandApperanceDetails.brandButtonShape)}"
					onclick={() => (policyDialogOpen = false)}>Okay</Button
				>
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}
