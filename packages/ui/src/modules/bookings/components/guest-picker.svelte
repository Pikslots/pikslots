<script lang="ts" module>
	export type Guest = { id: string; name: string; email?: string | null };
</script>

<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { createQuery } from '@tanstack/svelte-query';
	import { LoaderCircle, Plus, Search, UserRoundPlus, X } from '@lucide/svelte';
	import { debounceCustomerSearchQueryOptions } from '../../api/customer/debounce.customer.search.query';
	import AddNewCustomerDialog from '../../customers/dialog/add-new-customer.svelte';

	let {
		businessId,
		guests = $bindable([]),
		seats
	}: {
		businessId: string;
		guests: Guest[];
		seats: number;
	} = $props();

	let search = $state('');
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
		enabled: !!businessId && debouncedSearch.trim().length > 0
	}));

	const selectedIds = $derived(new Set(guests.map((g) => g.id)));
	const results = $derived((searchQuery.data ?? []).filter((c) => !selectedIds.has(c.id)));
	const showResults = $derived(search.trim().length > 0);
	const overBooked = $derived(guests.length > seats);

	function add(guest: Guest) {
		if (!selectedIds.has(guest.id)) guests = [...guests, guest];
		search = '';
		debouncedSearch = '';
	}

	function remove(id: string) {
		guests = guests.filter((g) => g.id !== id);
	}

	const initials = (name: string) =>
		name
			.split(' ')
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0]?.toUpperCase())
			.join('');
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center justify-between">
		<span
			class="text-xs font-semibold tracking-wide uppercase {overBooked
				? 'text-destructive'
				: 'text-muted-foreground'}"
		>
			{m.class_sessions_seats_count({ taken: guests.length, seats })}
		</span>
		<button
			type="button"
			class="flex cursor-pointer items-center gap-1 text-xs font-medium text-primary hover:underline dark:text-chart-1"
			onclick={() => openAddCustomer()}
		>
			<Plus class="size-3.5" />
			{m.customers_add_new()}
		</button>
	</div>

	<div class="relative">
		<InputGroup.Root>
			<InputGroup.Addon><Search /></InputGroup.Addon>
			<InputGroup.Input
				type="text"
				placeholder={m.bookings_customer_search_placeholder()}
				bind:value={search}
			/>
			{#if search.trim().length > 0}
				<InputGroup.Addon align="inline-end">
					<InputGroup.Button
						size="icon-xs"
						aria-label={m.bookings_customer_clear()}
						onclick={() => (search = '')}
					>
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
							onclick={() =>
								add({
									id: customer.id,
									name: `${customer.firstName} ${customer.lastName}`.trim(),
									email: customer.email
								})}
						>
							<span
								class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
							>
								{initials(`${customer.firstName} ${customer.lastName}`)}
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

	{#if guests.length > 0}
		<ul class="divide-y border">
			{#each guests as guest (guest.id)}
				<li class="flex items-center gap-3 px-3 py-2">
					<span
						class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
					>
						{initials(guest.name)}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm">{guest.name}</span>
						{#if guest.email}
							<span class="block truncate text-xs text-muted-foreground">{guest.email}</span>
						{/if}
					</span>
					<button
						type="button"
						class="flex size-7 cursor-pointer items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
						aria-label={m.class_sessions_remove_guest({ name: guest.name })}
						onclick={() => remove(guest.id)}
					>
						<X class="size-3.5" />
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<AddNewCustomerDialog bind:open={addCustomerOpen} initialName={addCustomerName} onCreated={add} />
