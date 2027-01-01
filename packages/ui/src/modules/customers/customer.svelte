<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { createQuery, createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { ConfirmDialog, NoticeDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import {
		describeUpcomingBookings,
		upcomingBookingsBlockingDelete
	} from '../api/common/has.upcoming.bookings';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import { getCustomersByBusinessQueryOptions } from '../api/customer/get.customers.by.business.query';
	import { getCustomerByIdQueryOptions } from '../api/customer/get.customer.by.id.query';
	import { deleteCustomerMutationOptions } from '../api/customer/delete.customer.mutation';
	import { exportCustomers } from '../api/customer/export.customers';
	import type { PartialCustomerModel } from '../api/customer/models/customer-model';
	import { toast } from 'svelte-sonner';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import Search from '@tabler/icons-svelte/icons/search';
	import Pencil from '@tabler/icons-svelte/icons/pencil';
	import DotsVertical from '@tabler/icons-svelte/icons/dots-vertical';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import ArrowLeft from '@tabler/icons-svelte/icons/arrow-left';
	import CalendarPlus from '@tabler/icons-svelte/icons/calendar-plus';
	import { IconFileExport, IconFileImport } from '@tabler/icons-svelte';
	import AddNewCustomer from './dialog/add-new-customer.svelte';
	import ImportCustomers from './dialog/import-customers.svelte';
	import EditCustomer from './dialog/edit-customer.svelte';
	import CustomerAboutTab from './tabs/customer-about-tab.svelte';
	import CustomerNotesTab from './tabs/customer-notes-tab.svelte';
	import CustomerAppointmentsTab from './tabs/customer-appointments-tab.svelte';
	import CustomerUpdatesTab from './tabs/customer-updates-tab.svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/stores';

	// ── State ─────────────────────────────────────────────────────────────────

	let search = $state('');
	let selectedCustomerId = $state<string | null>(null);
	// Phones show one panel at a time: the list, or the picked customer's details
	let showDetailOnMobile = $state(false);
	let activeTab = $state('about');
	let addCustomerOpen = $state(false);
	let editCustomerOpen = $state(false);
	let deleteCustomerId = $state<string | null>(null);
	let deleteCustomerName = $state<string>('');
	let blockedCustomerId = $state<string | null>(null); // the API refused: the customer still has upcoming bookings
	let customerDeleteBlocked = $state(false);
	let customerDeleteBlockedDescription = $state('');
	let exportingCustomers = $state(false);
	let importCustomersOpen = $state(false);

	// Bulk import and export are for owners only; the API refuses everyone else.
	const canImportExport = $derived(
		['Platform Owner', 'Business Owner'].includes(authStore.getPayloadData()?.role ?? '')
	);

	$effect(() => {
		if ($page.url.searchParams.get('add') === 'true') {
			addCustomerOpen = true;
			goto(resolve('/home/customers'), { replaceState: true, keepFocus: true });
		}
	});

	// ── Queries ───────────────────────────────────────────────────────────────

	const customersQuery = createQuery(() => ({
		...getCustomersByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const selectedCustomerQuery = createQuery(() => ({
		...getCustomerByIdQueryOptions(selectedCustomerId ?? ''),
		enabled: !!selectedCustomerId
	}));

	// ── Derived ───────────────────────────────────────────────────────────────

	const filteredCustomers = $derived(
		(customersQuery.data ?? []).filter((c) =>
			`${c.firstName} ${c.lastName}`.toLowerCase().includes(search.toLowerCase())
		)
	);

	const selectedCustomer = $derived(selectedCustomerQuery.data ?? null);

	// ── Mutations ─────────────────────────────────────────────────────────────

	const queryClient = useQueryClient();

	const deleteCustomerMutation = createMutation(() => ({
		...deleteCustomerMutationOptions(),
		onSuccess: () => {
			queryClient.invalidateQueries({
				queryKey: ['customers', businessStore.selectedBusiness?.id]
			});
			if (deleteCustomerId) {
				queryClient.removeQueries({ queryKey: ['customer', deleteCustomerId] });
			}
			if (selectedCustomerId === deleteCustomerId) selectedCustomerId = null;
			deleteCustomerId = null;
			deleteCustomerName = '';
			toast.success(m.customers_deleted());
		},
		onError: (error) => {
			const upcoming = upcomingBookingsBlockingDelete(error);
			if (!upcoming) {
				toast.error(m.customers_delete_failed());
				return;
			}
			blockedCustomerId = deleteCustomerId;
			customerDeleteBlockedDescription = m.delete_blocked_description({
				name: deleteCustomerName,
				upcoming: describeUpcomingBookings(upcoming)
			});
			deleteCustomerId = null;
			deleteCustomerName = '';
			customerDeleteBlocked = true;
		}
	}));

	function showBlockedCustomerAppointments() {
		if (!blockedCustomerId) return;
		selectedCustomerId = blockedCustomerId;
		activeTab = 'appointments';
	}

	// ── Helpers ───────────────────────────────────────────────────────────────

	function getInitial(customer: PartialCustomerModel): string {
		return customer.firstName.charAt(0).toUpperCase();
	}

	function confirmDelete(customer: PartialCustomerModel) {
		deleteCustomerId = customer.id;
		deleteCustomerName = `${customer.firstName} ${customer.lastName}`;
	}

	async function handleExportCustomers() {
		const businessId = businessStore.selectedBusiness?.id;

		if (!businessId) {
			toast.error(m.customers_export_no_business());
			return;
		}

		exportingCustomers = true;

		try {
			await exportCustomers(businessId);
			toast.success(m.customers_exported());
		} catch {
			toast.error(m.customers_export_failed());
		} finally {
			exportingCustomers = false;
		}
	}

	// ── Effect ───────────────────────────────────────────────────────────────
	$effect(() => {
		if (customersQuery.data && customersQuery.data.length > 0 && !selectedCustomerId) {
			selectedCustomerId = customersQuery.data[0].id;
		}
	});
</script>

<!-- Fills the viewport, so only the list and the detail tabs scroll, never the page. -->
<div class="flex h-page-fill overflow-hidden">
	<!-- ── Left panel ──────────────────────────────────────────────────────── -->
	<div
		class="{showDetailOnMobile
			? 'hidden'
			: 'flex'} w-full shrink-0 flex-col md:flex md:w-62.5 md:border-r"
	>
		<!-- Header -->
		<div class="flex items-center justify-between px-4 py-3">
			<h2 class="text-base font-semibold">{m.customers_title()}</h2>
			<Button onclick={() => (addCustomerOpen = true)}><Plus />{m.common_add()}</Button>
		</div>

		<!-- Tabs row: All | Options -->
		<div class="flex items-center gap-4 border-b px-4 pb-0">
			<button class="border-b-2 border-foreground pb-2 text-sm font-medium">
				{m.customers_tab_all()}
			</button>
			{#if canImportExport}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<button
								{...props}
								class="ml-auto flex items-center gap-1 pb-2 text-sm text-muted-foreground hover:text-foreground"
							>
								{m.customers_options()}
								<ChevronDown class="size-3" />
							</button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start" class="w-40 cursor-pointer">
						<DropdownMenu.Item class="cursor-pointer" onclick={() => (importCustomersOpen = true)}
							><IconFileImport></IconFileImport>{m.customers_import()}</DropdownMenu.Item
						>
						<DropdownMenu.Item
							class="cursor-pointer"
							disabled={exportingCustomers}
							onclick={handleExportCustomers}
							><IconFileExport></IconFileExport>{exportingCustomers
								? m.customers_exporting()
								: m.customers_export()}</DropdownMenu.Item
						>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		</div>

		<!-- Search -->
		<div class="px-4 py-2">
			<div class="relative">
				<Search class="absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
				<Input bind:value={search} placeholder={m.common_search()} class="pl-8" />
			</div>
		</div>

		<!-- Customer list -->
		<div class="no-scrollbar flex-1 overflow-y-auto">
			{#if customersQuery.isPending}
				<div class="flex items-center justify-center py-8 text-xs text-muted-foreground">
					{m.common_loading()}
				</div>
			{:else if filteredCustomers.length === 0}
				<div class="flex items-center justify-center py-8 text-xs text-muted-foreground">
					{m.customers_none_found()}
				</div>
			{:else}
				{#each filteredCustomers as customer (customer.id)}
					<div class="px-2 md:mx-auto md:w-55 md:px-0">
						<button
							onclick={() => {
								selectedCustomerId = customer.id;
								activeTab = 'about';
								showDetailOnMobile = true;
							}}
							class="flex w-full items-center gap-3 px-2 py-2.5 transition-colors
							{selectedCustomer?.id === customer.id ? 'bg-muted' : 'hover:bg-muted/50'}"
						>
							<Avatar.Root size="sm">
								{#if customer.profileImageUrl}
									<Avatar.Image
										src={customer.profileImageUrl}
										alt="{customer.firstName} {customer.lastName}"
									/>
								{/if}
								<Avatar.Fallback>{getInitial(customer)}</Avatar.Fallback>
							</Avatar.Root>
							<span class="text-sm">{customer.firstName} {customer.lastName}</span>
						</button>
					</div>
				{/each}
			{/if}
		</div>
	</div>

	<!-- ── Right panel ─────────────────────────────────────────────────────── -->
	<div
		class="{showDetailOnMobile ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col overflow-hidden md:flex"
	>
		<button
			type="button"
			class="flex items-center gap-1.5 px-4 pt-3 text-sm text-muted-foreground hover:text-foreground md:hidden"
			onclick={() => (showDetailOnMobile = false)}
		>
			<ArrowLeft size={16} />
			{m.customers_all()}
		</button>
		{#if selectedCustomerId && selectedCustomerQuery.isPending}
			<div class="flex flex-1 items-center justify-center text-sm text-muted-foreground">
				{m.common_loading()}
			</div>
		{:else if selectedCustomer}
			{@const customer = selectedCustomer}
			<div class="flex flex-1 flex-col overflow-hidden">
				<!-- Detail header -->
				<div class="flex items-center gap-3 px-6 py-4">
					<Avatar.Root class="size-12 text-base">
						{#if customer.profileImageUrl}
							<Avatar.Image
								src={customer.profileImageUrl}
								alt="{customer.firstName} {customer.lastName}"
							/>
						{/if}
						<Avatar.Fallback class="text-base">{getInitial(customer)}</Avatar.Fallback>
					</Avatar.Root>
					<span class="text-base font-semibold">{customer.firstName} {customer.lastName}</span>

					<div class="ml-auto flex items-center gap-1">
						<Button
							variant="ghost"
							size="icon"
							class="size-8"
							onclick={() => (editCustomerOpen = true)}
						>
							<Pencil class="size-4" />
						</Button>

						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<Button variant="ghost" size="icon" class="size-8" {...props}>
										<DotsVertical class="size-4" />
									</Button>
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end">
								<DropdownMenu.Item
									class="text-destructive focus:text-destructive"
									onclick={() => confirmDelete(customer)}
								>
									<Trash class="size-4" />
									{m.customers_delete()}
								</DropdownMenu.Item>
							</DropdownMenu.Content>
						</DropdownMenu.Root>

						<Button
							variant="outline"
							size="sm"
							class="gap-1.5"
							onclick={() => goto(resolve(`/home/bookings?create=true&customerId=${customer.id}`))}
						>
							<CalendarPlus class="size-4" />
							{m.customers_book_appointment()}
						</Button>
					</div>
				</div>

				<!-- Tabs -->
				<Tabs.Root bind:value={activeTab} class="flex flex-1 flex-col overflow-hidden">
					<Tabs.List
						variant="line"
						class="h-auto max-w-full justify-start overflow-x-auto overflow-y-hidden rounded-none px-6 *:flex-none"
					>
						<Tabs.Trigger value="about" class="pb-2">{m.customers_tab_about()}</Tabs.Trigger>
						<Tabs.Trigger value="notes" class="pb-2">{m.customers_tab_notes()}</Tabs.Trigger>
						<Tabs.Trigger value="appointments" class="pb-2"
							>{m.customers_tab_appointments()}</Tabs.Trigger
						>
						<Tabs.Trigger value="updates" class="pb-2">{m.customers_tab_updates()}</Tabs.Trigger>
					</Tabs.List>

					<Tabs.Content value="about" class="flex-1 overflow-y-auto px-6 py-4">
						<CustomerAboutTab {customer} />
					</Tabs.Content>

					<Tabs.Content value="notes" class="flex-1 overflow-y-auto px-6 py-4">
						<CustomerNotesTab {customer} />
					</Tabs.Content>

					<Tabs.Content value="appointments" class="flex-1 overflow-y-auto px-6 py-4">
						<CustomerAppointmentsTab {customer} />
					</Tabs.Content>

					<Tabs.Content value="updates" class="flex-1 overflow-y-auto px-6 py-4">
						<CustomerUpdatesTab {customer} />
					</Tabs.Content>
				</Tabs.Root>
			</div>
		{:else}
			<div class="flex flex-1 items-center justify-center text-sm text-muted-foreground">
				{m.customers_select_prompt()}
			</div>
		{/if}
	</div>
</div>

<!-- Add customer dialog -->
<AddNewCustomer
	bind:open={addCustomerOpen}
	onImport={canImportExport
		? () => {
				addCustomerOpen = false;
				importCustomersOpen = true;
			}
		: undefined}
/>
{#if canImportExport}
	<ImportCustomers bind:open={importCustomersOpen} />
{/if}

<!-- Edit customer dialog -->
{#if selectedCustomer}
	<EditCustomer bind:open={editCustomerOpen} customer={selectedCustomer} />
{/if}

<!-- Delete confirm dialog -->
<ConfirmDialog
	open={!!deleteCustomerId}
	title={m.customers_delete()}
	description={m.customers_delete_confirm({ name: deleteCustomerName })}
	confirmLabel={m.common_delete()}
	onConfirm={() => {
		if (!deleteCustomerId || !businessStore.selectedBusiness?.id) return;
		deleteCustomerMutation.mutate({
			customerId: deleteCustomerId,
			businessId: businessStore.selectedBusiness.id
		});
	}}
	onCancel={() => {
		deleteCustomerId = null;
		deleteCustomerName = '';
	}}
/>

<NoticeDialog
	bind:open={customerDeleteBlocked}
	title={m.delete_blocked_customer_title()}
	description={customerDeleteBlockedDescription}
	actionLabel={m.delete_blocked_see_appointments()}
	onAction={showBlockedCustomerAppointments}
/>
