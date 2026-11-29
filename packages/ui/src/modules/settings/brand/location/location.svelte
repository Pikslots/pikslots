<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import CircleHalf from '@tabler/icons-svelte/icons/circle-half';
	import type { SupportedCurrencies } from '@pikslots/shared';
	import { businessStore } from '../../../core/store/business.svelte';
	import BookingPagePreview from '../preview/booking-page-preview.svelte';
	import { formatLocationLine } from '../preview/booking-preview.types';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessLocation } from '../../../api/business/update.business.location.mutation';
	import type {
		BusinessUpdateLocationInput,
		BusinessUpdateLocationResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';
	import type { ICity, ICountry, IState } from 'country-state-city';
	import SearchableSelect, { type SearchableOption } from './searchable-select.svelte';
	import { loadCities, loadCountries, loadStates } from './location-data';

	const currencies: { value: SupportedCurrencies; label: string }[] = [
		{ value: 'PKR', label: 'Pakistan - PKR Rs' },
		{ value: 'USD', label: 'United States - USD $' },
		{ value: 'RUB', label: 'Russia - RUB ₽' }
	];

	const allTimezones = [...Intl.supportedValuesOf('timeZone'), 'UTC'];

	const business = $derived(businessStore.selectedBusiness);

	let address = $state('');
	let city = $state('');
	let cityState = $state('');
	let zip = $state('');
	let country = $state('');
	let currency = $state<SupportedCurrencies>('USD');
	let timeZone = $state('');

	$effect(() => {
		if (business) {
			address = business.locationDetails.address;
			city = business.locationDetails.city;
			cityState = business.locationDetails.state;
			zip = business.locationDetails.zip;
			country = business.locationDetails.country;
			currency = business.locationDetails.currency;
			timeZone = business.locationDetails.timeZone;
		}
	});

	// ________location data_________________
	let countries = $state<ICountry[]>([]);
	let states = $state<IState[]>([]);
	let cities = $state<ICity[]>([]);
	let isLoadingCountries = $state(true);
	let isLoadingCities = $state(false);

	$effect(() => {
		loadCountries()
			.then((list) => (countries = list))
			.catch(() => toast.error('Failed to load countries.'))
			.finally(() => (isLoadingCountries = false));
	});

	const selectedCountry = $derived(countries.find((c) => c.name === country));
	const countryCode = $derived(selectedCountry?.isoCode ?? '');
	const stateCode = $derived(states.find((s) => s.name === cityState)?.isoCode ?? '');

	$effect(() => {
		const code = countryCode;
		if (!code) {
			states = [];
			return;
		}
		loadStates(code).then((list) => {
			if (code === countryCode) states = list;
		});
	});

	$effect(() => {
		const cCode = countryCode;
		const sCode = stateCode;
		if (!cCode || !sCode) {
			cities = [];
			return;
		}
		isLoadingCities = true;
		loadCities(cCode, sCode)
			.then((list) => {
				if (cCode === countryCode && sCode === stateCode) cities = list;
			})
			.catch(() => toast.error('Failed to load cities.'))
			.finally(() => (isLoadingCities = false));
	});

	const countryOptions = $derived<SearchableOption[]>(
		countries.map((c) => ({ value: c.name, label: `${c.flag} ${c.name}` }))
	);
	const stateOptions = $derived<SearchableOption[]>(
		states.map((s) => ({ value: s.name, label: s.name }))
	);
	const cityOptions = $derived<SearchableOption[]>(
		cities.map((c) => ({ value: c.name, label: c.name }))
	);

	// Timezones of the selected country; falls back to every timezone when no country is set.
	const timezoneOptions = $derived.by<SearchableOption[]>(() => {
		const options: SearchableOption[] = selectedCountry?.timezones?.length
			? selectedCountry.timezones.map((tz) => ({
					value: tz.zoneName,
					label: tz.zoneName,
					hint: tz.gmtOffsetName
				}))
			: allTimezones.map((tz) => ({ value: tz, label: tz }));
		// Keep a previously saved timezone selectable even if it isn't in the country's list.
		if (timeZone && !options.some((o) => o.value === timeZone)) {
			options.unshift({ value: timeZone, label: timeZone });
		}
		return options;
	});

	function isSupportedCurrency(code: string | undefined): code is SupportedCurrencies {
		return currencies.some((c) => c.value === code);
	}

	// The country's own currency, shown as a hint when the backend doesn't support it yet.
	const unsupportedCountryCurrency = $derived(
		selectedCountry?.currency && !isSupportedCurrency(selectedCountry.currency)
			? selectedCountry.currency
			: null
	);

	function selectCountry(next: string) {
		if (next === country) return;
		country = next;
		cityState = '';
		city = '';
		const nextCountry = countries.find((c) => c.name === next);
		const zones = nextCountry?.timezones?.map((tz) => tz.zoneName) ?? [];
		if (zones.length > 0 && !zones.includes(timeZone)) timeZone = zones[0];
		if (isSupportedCurrency(nextCountry?.currency)) currency = nextCountry.currency;
	}

	function selectState(next: string) {
		if (next === cityState) return;
		cityState = next;
		city = '';
	}

	const isDirty = $derived(
		!!business &&
			(address !== business.locationDetails.address ||
				city !== business.locationDetails.city ||
				cityState !== business.locationDetails.state ||
				zip !== business.locationDetails.zip ||
				country !== business.locationDetails.country ||
				currency !== business.locationDetails.currency ||
				timeZone !== business.locationDetails.timeZone)
	);

	const updateMutation = createMutation<
		BusinessUpdateLocationResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateLocationInput
	>(() => ({
		mutationFn: updateBusinessLocation
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success('Location saved successfully.');
		}
		if (updateMutation.isError) {
			toast.error(
				updateMutation.error?.response?.data?.message ?? 'Failed to save. Please try again.'
			);
		}
	});

	function handleSave() {
		if (!business) return;
		updateMutation.mutate({
			id: business.id,
			address,
			city,
			state: cityState,
			zip,
			country,
			currency,
			timeZone
		});
	}
</script>

<!-- Page header -->
<div class="border-b px-4 lg:px-6">
	<div class="flex items-center justify-between py-3">
		<div class="flex items-center gap-3">
			<h1 class="text-sm font-semibold">Your brand</h1>
			<div class="flex items-center gap-1.5 text-xs text-muted-foreground">
				<CircleHalf size={14} />
				<span>35% complete</span>
			</div>
		</div>
		<Button size="sm" onclick={handleSave} disabled={!isDirty || updateMutation.isPending}>
			{updateMutation.isPending ? 'Saving...' : 'Save'}
		</Button>
	</div>
</div>

<!-- Two column layout -->
<div class="grid flex-1 grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-2 lg:px-6">
	<!-- Left: Form -->
	<div class="flex flex-col gap-8">
		<section class="flex flex-col gap-5">
			<div class="flex flex-col gap-1">
				<h2 class="text-xs font-semibold">Location</h2>
				<p class="text-xs text-muted-foreground">
					Provide a business address to list on your Booking Page.
				</p>
			</div>

			<!-- Address -->
			<div class="flex flex-col gap-2">
				<Label for="address">Address</Label>
				{#if business === null}
					<Skeleton class="h-9 w-full rounded-md" />
				{:else}
					<Input
						id="address"
						bind:value={address}
						placeholder="Business name, street name, apt, suite, floor"
					/>
				{/if}
			</div>

			<!-- Country -->
			<div class="flex flex-col gap-2">
				<Label>Country</Label>
				{#if business === null}
					<Skeleton class="h-9 w-full rounded-md" />
				{:else}
					<SearchableSelect
						options={countryOptions}
						value={country}
						onSelect={selectCountry}
						disabled={isLoadingCountries}
						placeholder={isLoadingCountries ? 'Loading countries...' : 'Select a country'}
						searchPlaceholder="Search countries..."
						emptyText="No countries found."
					/>
				{/if}
			</div>

			<!-- State + City -->
			<div class="grid grid-cols-2 gap-3">
				<div class="flex flex-col gap-2">
					<Label>State</Label>
					{#if business === null}
						<Skeleton class="h-9 w-full rounded-md" />
					{:else}
						<SearchableSelect
							options={stateOptions}
							value={cityState}
							onSelect={selectState}
							disabled={!country}
							allowCustom
							placeholder={country ? 'Select a state' : 'Select a country first'}
							searchPlaceholder="Search states..."
							emptyText="No states found."
						/>
					{/if}
				</div>
				<div class="flex flex-col gap-2">
					<Label>City</Label>
					{#if business === null}
						<Skeleton class="h-9 w-full rounded-md" />
					{:else}
						<SearchableSelect
							options={cityOptions}
							value={city}
							onSelect={(next) => (city = next)}
							disabled={!cityState || isLoadingCities}
							allowCustom
							placeholder={isLoadingCities
								? 'Loading cities...'
								: cityState
									? 'Select a city'
									: 'Select a state first'}
							searchPlaceholder="Search cities..."
							emptyText="No cities found."
						/>
					{/if}
				</div>
			</div>

			<!-- Zip -->
			<div class="flex flex-col gap-2">
				<Label for="zip">Zip or postal code</Label>
				{#if business === null}
					<Skeleton class="h-9 w-full rounded-md" />
				{:else}
					<Input id="zip" bind:value={zip} placeholder="000000" />
				{/if}
			</div>

			<!-- Currency -->
			<div class="flex flex-col gap-2">
				<Label>Currency</Label>
				{#if business === null}
					<Skeleton class="h-9 w-full rounded-md" />
				{:else}
					<Select.Root type="single" bind:value={currency}>
						<Select.Trigger class="w-full">
							{currencies.find((c) => c.value === currency)?.label ?? 'Select a currency'}
						</Select.Trigger>
						<Select.Content>
							{#each currencies as c (c.value)}
								<Select.Item value={c.value}>{c.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					{#if unsupportedCountryCurrency}
						<p class="text-xs text-muted-foreground">
							{unsupportedCountryCurrency} isn't supported yet. Choose one of the available currencies.
						</p>
					{/if}
				{/if}
			</div>

			<!-- Timezone -->
			<div class="flex flex-col gap-2">
				<Label>Timezone</Label>
				{#if business === null}
					<Skeleton class="h-9 w-full rounded-md" />
				{:else}
					<SearchableSelect
						options={timezoneOptions}
						value={timeZone}
						onSelect={(next) => (timeZone = next)}
						placeholder="Select a timezone"
						searchPlaceholder="Search timezones..."
						emptyText="No timezones found."
					/>
				{/if}
			</div>
		</section>
	</div>

	<!-- Right: Preview -->
	<BookingPagePreview
		{business}
		draft={{
			locationLine: formatLocationLine({ address, city, state: cityState, zip, country }),
			timeZone
		}}
	/>
</div>
