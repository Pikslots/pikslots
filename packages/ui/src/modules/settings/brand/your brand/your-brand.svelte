<script lang="ts">
	import { bookingPageUrl as bookingPageUrlFor } from '$utils/tenant-host';
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import BuildingStore from '@tabler/icons-svelte/icons/building-store';
	import Globe from '@tabler/icons-svelte/icons/globe';
	import MapPin from '@tabler/icons-svelte/icons/map-pin';
	import Clock from '@tabler/icons-svelte/icons/clock';
	import Wallet from '@tabler/icons-svelte/icons/wallet';
	import ExternalLink from '@tabler/icons-svelte/icons/external-link';
	import type { BusinessIndustry, SupportedCurrencies } from '@pikslots/shared';
	import { businessStore } from '../../../core/store/business.svelte';
	import BookingPagePreview from '../preview/booking-page-preview.svelte';
	import { DAYS, fromHHmm, timeLabel } from '$utils/working-hours';
	import { logoOrDefault } from '$lib/brand/default-business-images';

	const business = $derived(businessStore.selectedBusiness);

	const INDUSTRIES: Record<BusinessIndustry, string> = {
		salon_and_beauty: m.brand_industry_salon_and_beauty(),
		health_and_wellness: m.brand_industry_health_and_wellness(),
		fitness: m.brand_industry_fitness(),
		medical: m.brand_industry_medical(),
		education: m.brand_industry_education(),
		legal: m.brand_industry_legal(),
		financial: m.brand_industry_financial(),
		hospitality: m.brand_industry_hospitality(),
		retail: m.brand_industry_retail(),
		other: m.brand_industry_other()
	};

	const CURRENCIES: Record<SupportedCurrencies, string> = {
		USD: 'USD',
		PKR: 'PKR',
		RUB: 'RUB'
	};

	const bookingPageUrl = $derived(business ? bookingPageUrlFor(business.slug) : '');

	const locationLine = $derived(
		business
			? [
					business.locationDetails.address,
					business.locationDetails.city,
					business.locationDetails.state,
					business.locationDetails.zip,
					business.locationDetails.country
				]
					.filter(Boolean)
					.join(', ')
			: ''
	);

	const todayIndex = $derived((new Date().getDay() + 6) % 7);
	const today = $derived(DAYS[todayIndex]);
	const todayHours = $derived(
		business?.businessHours?.[today.key] ? business.businessHours[today.key] : null
	);
</script>

<!-- Page header -->
<div class="border-b px-4 lg:px-6">
	<div class="flex items-center justify-between py-3">
		<div class="flex items-center gap-2">
			<BuildingStore size={16} class="text-muted-foreground" />
			<h1 class="text-sm font-semibold">{m.settings_your_brand()}</h1>
		</div>
		{#if business}
			<Button size="sm" href={bookingPageUrl} target="_blank" rel="noopener noreferrer">
				<ExternalLink size={14} />
				{m.brand_view_booking_page()}
			</Button>
		{/if}
	</div>
</div>

<!-- Content -->
<div class="grid flex-1 grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-2 lg:px-6">
	<!-- Left column: read-only brand information -->
	<div class="flex flex-col gap-6">
		<!-- Brand details -->
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-xs">{m.brand_details()}</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-5">
				{#if business === null}
					<div class="flex gap-4">
						<Skeleton class="size-16 rounded-full" />
						<div class="flex flex-col gap-2">
							<Skeleton class="h-4 w-40" />
							<Skeleton class="h-3 w-24" />
						</div>
					</div>
					<Skeleton class="h-3 w-full" />
					<Skeleton class="h-3 w-2/3" />
				{:else}
					<div class="flex items-center gap-4">
						<img
							src={logoOrDefault(business.brandDetail.brandLogoUrl)}
							alt={m.brand_logo()}
							class="size-16 rounded-full border object-cover"
						/>
						<div class="flex flex-col gap-0.5">
							<span class="text-base font-semibold">{business.name}</span>
							<span class="text-xs text-muted-foreground">
								{INDUSTRIES[business.industry] ?? m.brand_industry_other()}
							</span>
						</div>
					</div>

					{#if business.about}
						<p class="text-xs leading-relaxed text-muted-foreground">{business.about}</p>
					{/if}

					<div class="flex flex-col gap-1.5">
						<span class="text-xs font-medium">{m.brand_booking_page_url()}</span>
						<a
							href={bookingPageUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex w-fit items-center gap-1 text-xs text-primary underline-offset-2 hover:underline"
						>
							<Globe size={14} />
							{bookingPageUrl}
						</a>
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		<!-- Location details -->
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-xs">{m.brand_location_details()}</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-4">
				{#if business === null}
					<Skeleton class="h-3 w-2/3" />
					<Skeleton class="h-3 w-1/2" />
					<Skeleton class="h-3 w-1/3" />
				{:else}
					{#if locationLine}
						<div class="flex items-start gap-2">
							<MapPin size={16} class="mt-0.5 shrink-0 text-muted-foreground" />
							<span class="text-xs leading-relaxed">{locationLine}</span>
						</div>
					{/if}

					<div class="flex items-center gap-2">
						<Wallet size={16} class="shrink-0 text-muted-foreground" />
						<span class="text-xs"
							>{CURRENCIES[business.locationDetails.currency] ??
								business.locationDetails.currency}</span
						>
					</div>

					<div class="flex items-center gap-2">
						<Clock size={16} class="shrink-0 text-muted-foreground" />
						<span class="text-xs">{business.locationDetails.timeZone || '—'}</span>
					</div>
				{/if}
			</Card.Content>
		</Card.Root>

		<!-- Business hours -->
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-xs">{m.prefs_show_hours()}</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col">
				<dl class="flex flex-col divide-y divide-border/90">
					{#if business === null}
						{#each { length: 3 } as _, i (i)}
							<div class="flex items-center justify-between py-2.5">
								<Skeleton class="h-3 w-16" />
								<Skeleton class="h-3 w-32" />
							</div>
						{/each}
					{:else}
						{#each DAYS as { key, label }, i (key)}
							{@const day = business.businessHours[key]}
							<div
								class="flex items-center justify-between py-2.5 {key === today.key
									? 'text-foreground'
									: 'text-muted-foreground'}"
							>
								<dt class="text-xs font-medium">
									{label}
									{#if key === today.key}
										<span
											class="ml-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground"
										>
											{m.common_today()}
										</span>
									{/if}
								</dt>
								<dd class="text-xs">
									{#if day.enabled}
										{timeLabel(fromHHmm(day.openTime))} – {timeLabel(fromHHmm(day.closeTime))}
									{:else}
										<span class="text-muted-foreground">{m.brand_day_off()}</span>
									{/if}
								</dd>
							</div>
						{/each}
					{/if}
				</dl>
			</Card.Content>
		</Card.Root>
	</div>

	<!-- Right: Preview -->
	<BookingPagePreview {business} />
</div>
