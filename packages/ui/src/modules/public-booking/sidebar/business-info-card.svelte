<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import Clock from '@tabler/icons-svelte/icons/clock';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import Headset from '@tabler/icons-svelte/icons/headset';
	import Chrome from '@tabler/icons-svelte/icons/brand-chrome';
	import Instagram from '@tabler/icons-svelte/icons/brand-instagram';
	import Facebook from '@tabler/icons-svelte/icons/brand-facebook';
	import HoursList from './hours-list.svelte';
	import { getBusinessHoursStatus } from '../utils/business-hours-status';
	import ContactUsDialog from '../dialogs/contact-us-dialog.svelte';
	import LocationDialog from '../dialogs/location-dialog.svelte';
	import type { PublicBusiness } from '../types';
	import Mail from '@tabler/icons-svelte/icons/mail';
	import Phone from '@tabler/icons-svelte/icons/phone';
	import MapPin from '@tabler/icons-svelte/icons/map-pin';

	let { business, onBook }: { business: PublicBusiness; onBook: () => void } = $props();

	let hoursExpanded = $state(true);
	let contactDialogOpen = $state(false);
	let LocationDialogOpen = $state(false);

	const status = $derived(
		getBusinessHoursStatus(business.businessHours, business.locationDetails.timeZone)
	);

	const hasContactDetails = $derived(() => {
		const { contactDetails } = business;

		const hasPrimaryPhone =
			!!contactDetails.primaryPhone.countryCode && !!contactDetails.primaryPhone.number;

		const hasAdditionalPhone = contactDetails.additionalPhones.some(
			(phone) => !!phone.countryCode && !!phone.number
		);

		return (
			!!contactDetails.primaryEmail ||
			hasPrimaryPhone ||
			contactDetails.additionalEmails.length > 0 ||
			hasAdditionalPhone
		);
	});

	// ________display only____________________________________
	const initials = $derived(
		business.name
			.split(' ')
			.map((word) => word[0])
			.join('')
			.slice(0, 2)
			.toUpperCase()
	);

	const primaryPhoneLabel = $derived(
		business.contactDetails.primaryPhone.number
			? `${business.contactDetails.primaryPhone.countryCode} ${business.contactDetails.primaryPhone.number}`.trim()
			: ''
	);

	const locationLine = $derived(
		[
			business.locationDetails.address,
			business.locationDetails.city,
			business.locationDetails.state,
			business.locationDetails.zip,
			business.locationDetails.country
		]
			.filter(Boolean)
			.join(', ')
	);

	const hasLocationDetails = $derived(
		business.locationDetails.address ||
			business.locationDetails.city ||
			business.locationDetails.country
	);
</script>

<div class="flex flex-col rounded-2xl border bg-card p-6 text-card-foreground shadow-sm">
	<!-- Identity -->
	<div
		class="flex size-18 items-center justify-center overflow-hidden rounded-full border bg-muted"
	>
		{#if business.brandDetail.brandLogoUrl}
			<img
				src={business.brandDetail.brandLogoUrl}
				alt="{business.name} logo"
				class="size-full object-cover"
			/>
		{:else}
			<span class="text-xl font-semibold text-muted-foreground">{initials}</span>
		{/if}
	</div>

	<h2 class="mt-5 text-xl font-bold">{business.name}</h2>
	{#if business.about}
		<p class="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
			{business.about}
		</p>
	{/if}

	{#if business.bookingSetup.bookAppointmentSectionVisible}
		<Button
			class="mt-5 h-11 w-full rounded-(--brand-radius) bg-(--brand) text-sm font-semibold text-(--brand-foreground) hover:bg-(--brand) hover:opacity-90"
			onclick={onBook}>Book now</Button
		>
	{/if}

	<!-- Contact & location -->
	{#if hasContactDetails() || hasLocationDetails}
		<div class="mt-6 flex flex-col gap-3 border-t pt-5 text-sm">
			{#if hasContactDetails()}
				{#if business.contactDetails.primaryEmail}
					<button
						type="button"
						class="flex cursor-pointer items-center gap-3 text-left hover:underline"
						onclick={() => (contactDialogOpen = true)}
					>
						<Mail size={16} class="shrink-0 text-muted-foreground" />
						<span class="truncate">{business.contactDetails.primaryEmail}</span>
					</button>
				{/if}
				{#if primaryPhoneLabel}
					<button
						type="button"
						class="flex cursor-pointer items-center gap-3 text-left hover:underline"
						onclick={() => (contactDialogOpen = true)}
					>
						<Phone size={16} class="shrink-0 text-muted-foreground" />
						<span>{primaryPhoneLabel}</span>
					</button>
				{/if}
				{#if !business.contactDetails.primaryEmail && !primaryPhoneLabel}
					<button
						type="button"
						class="flex cursor-pointer items-center gap-3 text-left hover:underline"
						onclick={() => (contactDialogOpen = true)}
					>
						<Headset size={16} class="shrink-0 text-muted-foreground" />
						<span>Contact us</span>
					</button>
				{/if}
			{/if}
			{#if hasLocationDetails}
				<button
					type="button"
					class="flex cursor-pointer items-start gap-3 text-left hover:underline"
					onclick={() => (LocationDialogOpen = true)}
				>
					<MapPin size={16} class="mt-0.5 shrink-0 text-muted-foreground" />
					<span class="line-clamp-2">{locationLine}</span>
				</button>
			{/if}
		</div>
	{/if}

	<!-- Opening hours -->
	{#if business.bookingCustomization.showBusinessHours}
		<div class="mt-6 border-t pt-5">
			<button
				type="button"
				class="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
				onclick={() => (hoursExpanded = !hoursExpanded)}
			>
				<span class="flex flex-col">
					<span class="text-sm font-semibold">Opening hours</span>
					<span class="flex items-center gap-1.5 text-xs text-muted-foreground">
						<Clock size={13} />
						{status.label}
					</span>
				</span>
				<ChevronDown
					size={16}
					class="shrink-0 text-muted-foreground transition-transform {hoursExpanded
						? 'rotate-180'
						: ''}"
				/>
			</button>

			{#if hoursExpanded}
				<div class="mt-3">
					<HoursList
						businessHours={business.businessHours}
						timeZone={business.locationDetails.timeZone}
					/>
				</div>
			{/if}
		</div>
	{/if}

	<!-- Links -->
	{#if business.businessLinks.Website || business.businessLinks.Instagram || business.businessLinks.Facebook}
		<div class="mt-6 flex flex-wrap items-center gap-2 border-t pt-5">
			{#if business.businessLinks.Website}
				<a
					href={business.businessLinks.Website}
					target="_blank"
					rel="noopener noreferrer"
					title="Website"
					class="flex size-9 items-center justify-center rounded-full border bg-muted text-foreground hover:bg-accent"
				>
					<Chrome size={18} />
				</a>
			{/if}
			{#if business.businessLinks.Instagram}
				<a
					href={business.businessLinks.Instagram}
					target="_blank"
					rel="noopener noreferrer"
					title="Instagram"
					class="flex size-9 items-center justify-center rounded-full border bg-muted text-foreground hover:bg-accent"
				>
					<Instagram size={18} />
				</a>
			{/if}
			{#if business.businessLinks.Facebook}
				<a
					href={business.businessLinks.Facebook}
					target="_blank"
					rel="noopener noreferrer"
					title="Facebook"
					class="flex size-9 items-center justify-center rounded-full border bg-muted text-foreground hover:bg-accent"
				>
					<Facebook size={18} />
				</a>
			{/if}
		</div>
	{/if}
</div>

<ContactUsDialog bind:open={contactDialogOpen} {business} />
<LocationDialog bind:open={LocationDialogOpen} {business} />
