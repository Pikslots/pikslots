<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { createQuery } from '@tanstack/svelte-query';
	import { CircleCheck, LoaderCircle, Plus, Search, UserRoundPlus, X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { debounceCustomerSearchQueryOptions } from '../../api/customer/debounce.customer.search.query';
	import AddNewCustomerDialog from '../../customers/dialog/add-new-customer.svelte';

	let {
		businessId,
		customerId = $bindable(''),
		search = $bindable(''),
		invalid = false,
		label
	}: {
		businessId: string;
		customerId: string;
		search: string;
		invalid?: boolean;
		label?: Snippet; // The field's label, drawn on the row with the add button
	} = $props();

	let debouncedSearch = $state('');
	let addCustomerOpen = $state(false);
	let addCustomerName = $state('');

	function openAddCustomer(name = '') {
		addCustomerName = name;
		addCustomerOpen = true;
	}

	$effect(() => {
		const value = search;
		const timer = setTimeout(() => (debouncedSearch = value), 500);
		return () => clearTimeout(timer);
	});

	const searchQuery = createQuery(() => ({
		...debounceCustomerSearchQueryOptions(businessId, debouncedSearch),
		enabled: !!businessId && debouncedSearch.trim().length > 0 && !customerId
	}));

	const results = $derived(searchQuery.data ?? []);
	const showResults = $derived(search.trim().length > 0 && !customerId);

	function select(id: string, name: string) {
		customerId = id;
		search = name;
		debouncedSearch = '';
	}

	function clear() {
		customerId = '';
		search = '';
		debouncedSearch = '';
	}

	// Focusing a picked customer starts a fresh search
	function onFocus() {
		if (customerId) clear();
	}

	const initials = (first: string, last: string) =>
		`${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();
</script>

<div class="flex items-center justify-between gap-2">
	{@render label?.()}
	<button
		type="button"
		class="flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-chart-1"
		onclick={() => openAddCustomer()}
	>
		<Plus class="size-3.5" />
		{m.customers_add_new()}
	</button>
</div>

<div class="relative">
	<InputGroup.Root>
		<InputGroup.Addon>
			{#if customerId}
				<CircleCheck class="text-emerald-600 dark:text-emerald-400" />
			{:else}
				<Search />
			{/if}
		</InputGroup.Addon>
		<InputGroup.Input
			type="text"
			placeholder={m.bookings_customer_search_placeholder()}
			aria-invalid={invalid || undefined}
			bind:value={search}
			onfocus={onFocus}
		/>
		{#if customerId || search.trim().length > 0}
			<InputGroup.Addon align="inline-end">
				<InputGroup.Button size="icon-xs" aria-label={m.bookings_customer_clear()} onclick={clear}>
					<X />
				</InputGroup.Button>
			</InputGroup.Addon>
		{/if}
	</InputGroup.Root>

	{#if showResults}
		<div class="mt-1 max-h-52 w-full overflow-y-auto border bg-popover shadow-sm">
			{#if searchQuery.isPending}
				<div class="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
					<LoaderCircle class="size-3.5 animate-spin" />
					{m.bookings_customer_searching()}
				</div>
			{:else if results.length === 0}
				<div class="px-3 py-2.5 text-xs text-muted-foreground">
					{m.bookings_customer_none_found()}
				</div>
				<button
					type="button"
					class="flex w-full cursor-pointer items-center gap-2 border-t px-3 py-2.5 text-left text-sm text-primary hover:bg-accent dark:text-chart-1"
					onclick={() => openAddCustomer(search)}
				>
					<UserRoundPlus class="size-4 shrink-0" />
					<span class="truncate">{m.bookings_customer_add_named({ name: search.trim() })}</span>
				</button>
			{:else}
				{#each results as customer (customer.id)}
					<button
						type="button"
						class="flex w-full items-center gap-3 border-b px-3 py-2 text-left last:border-b-0 hover:bg-accent hover:text-accent-foreground"
						onclick={() => select(customer.id, `${customer.firstName} ${customer.lastName}`)}
					>
						<span
							class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
						>
							{initials(customer.firstName, customer.lastName)}
						</span>
						<span class="min-w-0">
							<span class="block truncate text-sm">{customer.firstName} {customer.lastName}</span>
							{#if customer.email}
								<span class="block truncate text-xs text-muted-foreground">{customer.email}</span>
							{/if}
						</span>
					</button>
				{/each}
			{/if}
		</div>
	{/if}
</div>

<AddNewCustomerDialog
	bind:open={addCustomerOpen}
	initialName={addCustomerName}
	onCreated={(customer) => select(customer.id, customer.name)}
/>
