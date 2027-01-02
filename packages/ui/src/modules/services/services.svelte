<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { roleLabel } from '$lib/i18n/roles';
	import { formatDuration } from '$utils/format-time-duration';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import * as Tooltip from '$lib/components/ui/tooltip/index.js';
	import * as Accordion from '$lib/components/ui/accordion/index.js';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import School from '@tabler/icons-svelte/icons/school';
	import Search from '@tabler/icons-svelte/icons/search';
	import Link from '@tabler/icons-svelte/icons/link';
	import Copy from '@tabler/icons-svelte/icons/copy';
	import DotsVertical from '@tabler/icons-svelte/icons/dots-vertical';
	import Adjustments from '@tabler/icons-svelte/icons/adjustments';
	import NewServiceGroupDialog from './dialog/new-service-group.svelte';
	import EditServiceGroupDialog from './dialog/edit-service-group.svelte';
	import NewClassGroupDialog from './dialog/new-class-group.svelte';
	import EditClassGroupDialog from './dialog/edit-class-group.svelte';
	import type { ServiceGroupModel } from '../api/service-group/models/service-group-model';
	import type { ClassGroupModel } from '../api/class-group/models/class-group-model';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import ChevronUp from '@tabler/icons-svelte/icons/chevron-up';
	import {
		createQueries,
		createQuery,
		createMutation,
		useQueryClient
	} from '@tanstack/svelte-query';
	import { getServiceGroupsByBusinessQueryOptions } from '../api/service-group/get.service.groups.by.business.query';
	import { getServicesByBusinessQueryOptions } from '../api/service/get.services.by.business.query';
	import { getServicesByGroupQueryOptions } from '../api/service-group-assignment/get.services.by.group.query';
	import { getServicesByUserQueryOptions } from '../api/service-user-assignment/get.services.by.user.query';
	import { getUsersByServiceQueryOptions } from '../api/service-user-assignment/get.users.by.service.query';
	import { getUsersInsideBusinessQueryOptions } from '../api/user/get.users.inside.business.query';
	import { deleteServiceGroupMutationOptions } from '../api/service-group/delete.service.group.mutation';
	import { deleteServiceMutationOptions } from '../api/service/delete.service.mutation';
	import { getClassGroupsByBusinessQueryOptions } from '../api/class-group/get.class.groups.by.business.query';
	import { getClassesByBusinessQueryOptions } from '../api/class/get.classes.by.business.query';
	import { getClassesByGroupQueryOptions } from '../api/class-group-assignment/get.classes.by.group.query';
	import { deleteClassGroupMutationOptions } from '../api/class-group/delete.class.group.mutation';
	import { deleteClassMutationOptions } from '../api/class/delete.class.mutation';
	import { registerServiceMutationOptions } from '../api/service/register.service.mutation';
	import { registerClassMutationOptions } from '../api/class/register.class.mutation';
	import { getGroupsByServiceQueryOptions } from '../api/service-group/get.groups.by.service.query';
	import { getGroupsByClassQueryOptions } from '../api/class-group-assignment/get.groups.by.class.query';
	import { copyTitle } from './utils/copy-title';
	import type { ClassResponse, ServiceResponse } from '@pikslots/shared';
	import { ConfirmDialog, NoticeDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import {
		describeUpcomingBookings,
		upcomingBookingsBlockingDelete
	} from '../api/common/has.upcoming.bookings';
	import { toast } from 'svelte-sonner';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import { IconBriefcase } from '@tabler/icons-svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Pencil from '@tabler/icons-svelte/icons/pencil';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import ExternalLink from '@tabler/icons-svelte/icons/external-link';
	import Qrcode from '@tabler/icons-svelte/icons/qrcode';
	import Share from '@tabler/icons-svelte/icons/share';
	import EyeOff from '@tabler/icons-svelte/icons/eye-off';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import PikslotEmpty from '$lib/components/pikslot-empty.svelte';
	import Briefcase from '@tabler/icons-svelte/icons/briefcase';
	import InfoCircle from '@tabler/icons-svelte/icons/info-circle';
	import { formatCost } from './utils/service-format';
	import { bookingPageUrl, teamMemberBookingPageUrl } from '$utils/tenant-host';

	// ── State ───────────────────────────────────────────────────────────────────

	let search = $state('');
	let selectedGroupId = $state<string | null>(null);
	let selectedUserId = $state<string | null>(null);
	let selectedClassGroupId = $state<string | null>(null);
	let rightPanelView = $state<'services' | 'classes'>('services');
	let newGroupDialogOpen = $state(false);
	let openAccordionItems = $state<string[]>(['services', 'classes']);
	let deleteGroupId = $state<string | null>(null);
	let deleteGroupName = $state<string>('');
	let deleteServiceId = $state<string | null>(null);
	let deleteServiceTitle = $state<string>('');
	let serviceDeleteBlocked = $state(false); // the API refused: the service still has upcoming bookings
	let serviceDeleteBlockedDescription = $state('');
	let editGroupDialogOpen = $state(false);
	let editingGroup = $state<ServiceGroupModel | null>(null);
	let newClassGroupDialogOpen = $state(false);
	let editClassGroupDialogOpen = $state(false);
	let editingClassGroup = $state<ClassGroupModel | null>(null);
	let deleteClassGroupId = $state<string | null>(null);
	let deleteClassGroupName = $state<string>('');
	let deleteClassId = $state<string | null>(null);
	let deleteClassTitle = $state<string>('');
	let classDeleteBlocked = $state(false); // the API refused: guests are booked on an upcoming session
	let classDeleteBlockedDescription = $state('');

	function toggleAccordionItem(item: string) {
		if (openAccordionItems.includes(item)) {
			openAccordionItems = openAccordionItems.filter((i) => i !== item);
		} else {
			openAccordionItems = [...openAccordionItems, item];
		}
	}

	// ── Queries ──────────────────────────────────────────────────────────────────

	const serviceGroupsQuery = createQuery(() => ({
		...getServiceGroupsByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const servicesQuery = createQuery(() => ({
		...getServicesByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const classGroupsQuery = createQuery(() => ({
		...getClassGroupsByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const classesQuery = createQuery(() => ({
		...getClassesByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const serviceGroups = $derived(serviceGroupsQuery.data ?? []);
	const services = $derived(servicesQuery.data ?? []);
	const classGroups = $derived(classGroupsQuery.data ?? []);
	const classes = $derived(classesQuery.data ?? []);

	const usersQuery = createQuery(() => ({
		...getUsersInsideBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const servicesByGroupQuery = createQuery(() => getServicesByGroupQueryOptions(selectedGroupId));
	const servicesByUserQuery = createQuery(() => ({
		...getServicesByUserQueryOptions(selectedUserId),
		enabled: !!selectedUserId
	}));
	const classesByGroupQuery = createQuery(() =>
		getClassesByGroupQueryOptions(selectedClassGroupId)
	);

	const currentUserPayload = $derived(authStore.getPayloadData());
	const isRestrictedRole = $derived(
		currentUserPayload?.role === 'Standard' || currentUserPayload?.role === 'Enhanced'
	);
	const currentUserId = $derived(isRestrictedRole ? (currentUserPayload?.userId ?? null) : null);

	const servicesByCurrentUserQuery = createQuery(() => ({
		...getServicesByUserQueryOptions(currentUserId),
		enabled: isRestrictedRole && currentUserId !== null
	}));

	const users = $derived(usersQuery.data ?? []);

	// One cached query per service — there's no bulk "assignments by business" endpoint
	const serviceMembersQueries = createQueries(() => ({
		queries: services.map((s) => getUsersByServiceQueryOptions(s.id))
	}));

	// Assigned team members per service, enriched with avatar and role from the users list
	const membersByServiceId = $derived(
		new Map(
			services.map((s, i) => [
				s.id,
				(serviceMembersQueries[i]?.data ?? []).map((assigned) => {
					const user = users.find((u) => u.id === assigned.id);
					return {
						id: assigned.id,
						firstName: user?.name.firstName ?? assigned.firstName,
						lastName: user?.name.lastName ?? assigned.lastName,
						avatarUrl: user?.avatarUrl ?? null,
						role: user?.role ?? null
					};
				})
			])
		)
	);

	const MAX_VISIBLE_MEMBERS = 4;

	const queryClient = useQueryClient();

	// ── Mutations ────────────────────────────────────────────────────────────────

	const deleteServiceGroupMutation = createMutation(() => ({
		...deleteServiceGroupMutationOptions(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['service-groups'] });
			if (selectedGroupId === deleteGroupId) selectedGroupId = null;
			deleteGroupId = null;
			toast.success(m.common_deleted_named({ name: deleteGroupName }));
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.services_delete_group_failed());
		}
	}));

	const deleteServiceMutation = createMutation(() => ({
		...deleteServiceMutationOptions(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['services'] });
			deleteServiceId = null;
			toast.success(m.common_deleted_named({ name: deleteServiceTitle }));
		},
		onError: (error) => {
			const upcoming = upcomingBookingsBlockingDelete(error);
			if (upcoming) {
				deleteServiceId = null;
				serviceDeleteBlockedDescription = m.delete_blocked_description({
					name: deleteServiceTitle,
					upcoming: describeUpcomingBookings(upcoming)
				});
				serviceDeleteBlocked = true;
				return;
			}
			toast.error(error.response?.data?.message ?? m.services_delete_service_failed());
		}
	}));

	const duplicateServiceMutation = createMutation(() => ({
		...registerServiceMutationOptions(),
		onSuccess: (_data, input) => {
			queryClient.invalidateQueries({ queryKey: ['services'] });
			queryClient.invalidateQueries({ queryKey: ['service-group-assignments'] });
			toast.success(m.services_duplicated({ name: input.title }));
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.services_duplicate_failed());
		}
	}));

	const duplicateClassMutation = createMutation(() => ({
		...registerClassMutationOptions(),
		onSuccess: (_data, input) => {
			queryClient.invalidateQueries({ queryKey: ['classes'] });
			queryClient.invalidateQueries({ queryKey: ['class-group-assignments'] });
			toast.success(m.services_duplicated({ name: input.title }));
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.services_duplicate_failed());
		}
	}));

	// A copy keeps the team members and groups of the original. Its image is not copied:
	// the API only stores an image that was uploaded for that record.
	async function duplicateService(service: ServiceResponse) {
		if (duplicateServiceMutation.isPending) return;
		try {
			const [members, groups] = await Promise.all([
				queryClient.fetchQuery(getUsersByServiceQueryOptions(service.id)),
				queryClient.fetchQuery(getGroupsByServiceQueryOptions(service.id))
			]);
			duplicateServiceMutation.mutate({
				title: copyTitle(service.title, (title) => m.services_copy_title({ title })),
				description: service.description,
				serviceAvatar: '',
				durationInMins: service.durationInMins,
				bufferTimeInMins: service.bufferTimeInMins,
				cost: service.cost,
				businessId: service.businessId,
				isHiddenFromBookingPage: service.isHiddenFromBookingPage,
				associatedUsers: members.map((member) => member.id),
				associatedServiceGroups: groups.map((group) => group.id),
				colorCode: service.colorCode
			});
		} catch {
			toast.error(m.services_duplicate_failed());
		}
	}

	async function duplicateClass(cls: ClassResponse) {
		if (duplicateClassMutation.isPending) return;
		try {
			const groups = await queryClient.fetchQuery(getGroupsByClassQueryOptions(cls.id));
			duplicateClassMutation.mutate({
				title: copyTitle(cls.title, (title) => m.services_copy_title({ title })),
				description: cls.description,
				imagesUrls: [],
				durationInMins: cls.durationInMins,
				seats: cls.seats,
				cost: cls.cost,
				businessId: cls.businessId,
				isHiddenFromBookingPage: cls.isHiddenFromBookingPage,
				colorCode: cls.colorCode,
				associatedClassGroupIds: groups.map((group) => group.id)
			});
		} catch {
			toast.error(m.services_duplicate_failed());
		}
	}

	const deleteClassGroupMutation = createMutation(() => ({
		...deleteClassGroupMutationOptions(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['class-groups'] });
			if (selectedClassGroupId === deleteClassGroupId) selectedClassGroupId = null;
			deleteClassGroupId = null;
			toast.success(m.common_deleted_named({ name: deleteClassGroupName }));
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.services_delete_class_group_failed());
		}
	}));

	const deleteClassMutation = createMutation(() => ({
		...deleteClassMutationOptions(),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['classes'] });
			deleteClassId = null;
			toast.success(m.common_deleted_named({ name: deleteClassTitle }));
		},
		onError: (error) => {
			const upcoming = upcomingBookingsBlockingDelete(error);
			if (upcoming) {
				deleteClassId = null;
				classDeleteBlockedDescription = m.delete_blocked_class_description({
					name: deleteClassTitle,
					upcoming: describeUpcomingBookings(upcoming)
				});
				classDeleteBlocked = true;
				return;
			}
			toast.error(error.response?.data?.message ?? m.services_delete_class_failed());
		}
	}));

	const businessBookingUrl = $derived(
		businessStore.selectedBusiness?.slug ? bookingPageUrl(businessStore.selectedBusiness.slug) : ''
	);

	// The staff filter only applies to services; restricted roles always see their own link
	const bookingUrlMember = $derived.by(() => {
		const memberId = isRestrictedRole
			? currentUserId
			: rightPanelView === 'services'
				? selectedUserId
				: null;
		return memberId ? (users.find((m) => m.id === memberId) ?? null) : null;
	});

	// "All staff" shows the business page; a picked member gets their own `/{username}` page
	const bookingUrl = $derived(
		bookingUrlMember && businessStore.selectedBusiness?.slug
			? teamMemberBookingPageUrl(businessStore.selectedBusiness.slug, bookingUrlMember.username)
			: businessBookingUrl
	);

	// ── Derived ─────────────────────────────────────────────────────────────────

	const visibleServices = $derived(() => {
		let result = services;
		if (isRestrictedRole) {
			const userServiceIds = new Set(servicesByCurrentUserQuery.data?.map((s) => s.id) ?? []);
			result = result.filter((s) => userServiceIds.has(s.id));
		}
		if (selectedGroupId) {
			const groupServiceIds = new Set(servicesByGroupQuery.data?.map((s) => s.id) ?? []);
			result = result.filter((s) => groupServiceIds.has(s.id));
		}
		if (selectedUserId) {
			const userServiceIds = new Set(servicesByUserQuery.data?.map((s) => s.id) ?? []);
			result = result.filter((s) => userServiceIds.has(s.id));
		}
		return result;
	});

	const filteredServices = $derived(
		visibleServices().filter((s) => s.title.toLowerCase().includes(search.toLowerCase()))
	);

	const visibleClasses = $derived(() => {
		let result = classes;
		if (selectedClassGroupId) {
			const groupClassIds = new Set(classesByGroupQuery.data?.map((c) => c.id) ?? []);
			result = result.filter((c) => groupClassIds.has(c.id));
		}
		return result;
	});

	const filteredClasses = $derived(
		visibleClasses().filter((c) => c.title.toLowerCase().includes(search.toLowerCase()))
	);

	const business = $derived(businessStore.selectedBusiness ?? null);

	// ── Helpers ─────────────────────────────────────────────────────────────────

	function openTeamMember(userId: string) {
		goto(`${resolve('/home/settings/team')}?userId=${encodeURIComponent(userId)}`);
	}

	async function copyBookingUrl() {
		if (!bookingUrl) return;
		try {
			await navigator.clipboard.writeText(bookingUrl);
			toast.success(m.services_booking_link_copied());
		} catch {
			toast.error(m.services_copy_link_failed());
		}
	}
</script>

<NewServiceGroupDialog bind:open={newGroupDialogOpen} {services} />
<EditServiceGroupDialog bind:open={editGroupDialogOpen} bind:group={editingGroup} {services} />
<NewClassGroupDialog bind:open={newClassGroupDialogOpen} {classes} />
<EditClassGroupDialog
	bind:open={editClassGroupDialogOpen}
	bind:group={editingClassGroup}
	{classes}
/>

<ConfirmDialog
	open={!!deleteGroupId}
	title={m.services_delete_group_title()}
	description={m.services_delete_group_description({ name: deleteGroupName })}
	loading={deleteServiceGroupMutation.isPending}
	onConfirm={() => deleteServiceGroupMutation.mutate(deleteGroupId!)}
	onCancel={() => (deleteGroupId = null)}
/>

<ConfirmDialog
	open={!!deleteServiceId}
	title={m.services_delete_service_title()}
	description={m.services_delete_item_description({ name: deleteServiceTitle })}
	loading={deleteServiceMutation.isPending}
	onConfirm={() => deleteServiceMutation.mutate(deleteServiceId!)}
	onCancel={() => (deleteServiceId = null)}
/>

<NoticeDialog
	bind:open={serviceDeleteBlocked}
	title={m.delete_blocked_service_title()}
	description={serviceDeleteBlockedDescription}
/>

<ConfirmDialog
	open={!!deleteClassGroupId}
	title={m.services_delete_class_group_title()}
	description={m.services_delete_class_group_description({ name: deleteClassGroupName })}
	loading={deleteClassGroupMutation.isPending}
	onConfirm={() => deleteClassGroupMutation.mutate(deleteClassGroupId!)}
	onCancel={() => (deleteClassGroupId = null)}
/>

<ConfirmDialog
	open={!!deleteClassId}
	title={m.services_delete_class_title()}
	description={m.services_delete_item_description({ name: deleteClassTitle })}
	loading={deleteClassMutation.isPending}
	onConfirm={() => deleteClassMutation.mutate(deleteClassId!)}
	onCancel={() => (deleteClassId = null)}
/>

<NoticeDialog
	bind:open={classDeleteBlocked}
	title={m.delete_blocked_class_title()}
	description={classDeleteBlockedDescription}
/>

{#if !isRestrictedRole && !servicesQuery.isPending && services.length === 0 && !classesQuery.isPending && classes.length === 0}
	<div class="flex h-full min-h-0 flex-1 items-center justify-center">
		<PikslotEmpty
			icon={Briefcase}
			title={m.services_empty_title()}
			description={m.services_empty_description()}
			buttonLabel={m.services_add_service()}
			onclick={() => goto(resolve('/home/services/new'))}
		/>
	</div>
{:else}
	<!--
		From md the panels sit side by side and fill the viewport, so only the group list and the
		service rows scroll. On phones they stack and the page scrolls as before.
	-->
	<div
		class="flex h-full min-h-0 flex-1 flex-col md:h-page-fill md:flex-none md:flex-row md:overflow-hidden"
	>
		<!-- ── Left: groups sidebar ──────────────────────────────────────────── -->
		<div class="flex w-full shrink-0 flex-col border-b md:w-64 md:border-r md:border-b-0">
			<div class="flex items-center justify-between border-b px-4 py-3">
				<span class="text-sm font-semibold">{m.services_groups()}</span>
			</div>

			<div class="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
				<Accordion.Root type="multiple" bind:value={openAccordionItems}>
					<!-- Services -->
					<Accordion.Item value="services" class="">
						<div class="flex items-center justify-between px-3 py-2">
							<button
								type="button"
								onclick={() => {
									selectedGroupId = null;
									rightPanelView = 'services';
								}}
								class="text-sm font-medium"
								>{m.services_count({ count: filteredServices.length ?? 0 })}</button
							>
							<button
								type="button"
								onclick={() => toggleAccordionItem('services')}
								class="text-muted-foreground hover:text-foreground"
							>
								{#if openAccordionItems.includes('services')}
									<ChevronUp size={14} />
								{:else}
									<ChevronDown size={14} />
								{/if}
							</button>
						</div>
						<Accordion.Content class="p-0">
							{#each serviceGroups as group (group.id)}
								<div class="group/item relative flex items-center">
									<button
										type="button"
										onclick={() => {
											selectedGroupId = selectedGroupId === group.id ? null : group.id;
											rightPanelView = 'services';
										}}
										class="flex flex-1 items-center py-1.5 pr-8 pl-6 text-left text-sm transition-colors hover:bg-accent
										{selectedGroupId === group.id ? 'bg-accent font-medium' : 'text-muted-foreground'}"
									>
										{group.name}
									</button>
									<div class="absolute right-1 opacity-0 group-hover/item:opacity-100">
										<DropdownMenu.Root>
											<DropdownMenu.Trigger>
												{#snippet child({ props })}
													<Button variant="ghost" size="icon-sm" {...props}>
														<DotsVertical size={13} />
													</Button>
												{/snippet}
											</DropdownMenu.Trigger>
											<DropdownMenu.Content align="end" class="w-36">
												<DropdownMenu.Item
													class="cursor-pointer"
													onclick={() => {
														editingGroup = group;
														editGroupDialogOpen = true;
													}}><Pencil /> {m.common_edit()}</DropdownMenu.Item
												>
												<DropdownMenu.Separator />
												<DropdownMenu.Item
													class="cursor-pointer text-destructive focus:text-destructive"
													onclick={() => {
														deleteGroupId = group.id;
														deleteGroupName = group.name;
													}}><Trash />{m.common_delete()}</DropdownMenu.Item
												>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</div>
								</div>
							{/each}
							<button
								type="button"
								onclick={() => (newGroupDialogOpen = true)}
								class="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-muted-foreground hover:text-foreground"
							>
								<Plus size={13} />
								{m.services_new_group()}
							</button>
						</Accordion.Content>
					</Accordion.Item>

					<!-- Classes -->
					<Accordion.Item value="classes" class="">
						<div class="flex items-center justify-between px-3 py-2">
							<button
								type="button"
								onclick={() => {
									selectedClassGroupId = null;
									rightPanelView = 'classes';
								}}
								class="text-sm font-medium"
								>{m.services_classes_count({ count: classesQuery.data?.length ?? 0 })}</button
							>
							<button
								type="button"
								onclick={() => toggleAccordionItem('classes')}
								class="text-muted-foreground hover:text-foreground"
							>
								{#if openAccordionItems.includes('classes')}
									<ChevronUp size={14} />
								{:else}
									<ChevronDown size={14} />
								{/if}
							</button>
						</div>
						<Accordion.Content class="p-0">
							{#each classGroups as group (group.id)}
								<div class="group/item relative flex items-center">
									<button
										type="button"
										onclick={() => {
											selectedClassGroupId = selectedClassGroupId === group.id ? null : group.id;
											rightPanelView = 'classes';
										}}
										class="flex flex-1 items-center py-1.5 pr-8 pl-6 text-left text-sm transition-colors hover:bg-accent
										{selectedClassGroupId === group.id ? 'bg-accent font-medium' : 'text-muted-foreground'}"
									>
										{group.name}
									</button>
									<div class="absolute right-1 opacity-0 group-hover/item:opacity-100">
										<DropdownMenu.Root>
											<DropdownMenu.Trigger>
												{#snippet child({ props })}
													<Button variant="ghost" size="icon-sm" {...props}>
														<DotsVertical size={13} />
													</Button>
												{/snippet}
											</DropdownMenu.Trigger>
											<DropdownMenu.Content align="end" class="w-36">
												<DropdownMenu.Item
													class="cursor-pointer"
													onclick={() => {
														editingClassGroup = group;
														editClassGroupDialogOpen = true;
													}}><Pencil /> {m.common_edit()}</DropdownMenu.Item
												>
												<DropdownMenu.Separator />
												<DropdownMenu.Item
													class="cursor-pointer text-destructive focus:text-destructive"
													onclick={() => {
														deleteClassGroupId = group.id;
														deleteClassGroupName = group.name;
													}}><Trash />{m.common_delete()}</DropdownMenu.Item
												>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</div>
								</div>
							{/each}
							<button
								type="button"
								onclick={() => (newClassGroupDialogOpen = true)}
								class="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs text-muted-foreground hover:text-foreground"
							>
								<Plus size={13} />
								{m.services_new_class_group()}
							</button>
						</Accordion.Content>
					</Accordion.Item>
				</Accordion.Root>
			</div>
		</div>

		<!-- ── Right: content panel ────────────────────────────────────────────── -->
		<div class="flex min-w-0 flex-1 flex-col overflow-hidden">
			<!-- Header -->
			<div class="flex items-center justify-between border-b px-5 py-3">
				<h2 class="text-base font-semibold">
					{rightPanelView === 'services' ? m.services_title() : m.services_classes()}
				</h2>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button size="sm" class="gap-1.5" {...props}>
								<Plus size={15} />
								{m.common_add()}
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="w-36">
						<DropdownMenu.Item
							class="cursor-pointer gap-2"
							onclick={() => goto(resolve('/home/services/new'))}
						>
							<IconBriefcase size={15} class="text-muted-foreground" />
							{m.services_service()}
						</DropdownMenu.Item>
						<DropdownMenu.Item
							class="cursor-pointer gap-2"
							onclick={() => goto(resolve('/home/services/classes/new'))}
						>
							<School size={15} class="text-muted-foreground" />
							{m.services_class()}
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>

			<!-- Toolbar -->
			<div class="flex flex-wrap items-center gap-3 border-b px-5 py-2.5">
				<!-- Staff filter dropdown (services only) -->
				{#if rightPanelView === 'services'}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" size="sm" class="gap-2 text-xs" {...props}>
									<Avatar.Root class="size-5 text-[10px]">
										<Avatar.Fallback class="bg-primary text-[10px] text-primary-foreground">
											{#if selectedUserId}
												{@const u = users.find((m) => m.id === selectedUserId)}
												{u ? u.name.firstName[0] + u.name.lastName[0] : '?'}
											{:else if isRestrictedRole && currentUserId !== null}
												{@const u = users.find((m) => m.id === currentUserId)}
												{u ? u.name.firstName[0] + u.name.lastName[0] : '?'}
											{:else}
												{m.common_all()}
											{/if}
										</Avatar.Fallback>
									</Avatar.Root>
									{#if selectedUserId}
										{@const u = users.find((m) => m.id === selectedUserId)}
										{u ? u.name.firstName + ' ' + u.name.lastName : m.services_staff()}
									{:else if isRestrictedRole && currentUserId !== null}
										{@const u = users.find((m) => m.id === currentUserId)}
										{u ? u.name.firstName + ' ' + u.name.lastName : m.services_staff()}
									{:else}
										{m.services_all_staff()}
									{/if}
									<ChevronDown size={12} class="text-muted-foreground" />
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="start" class="w-44">
							<DropdownMenu.Item onclick={() => (selectedUserId = null)}
								>{m.services_all_staff()}</DropdownMenu.Item
							>
							{#each users as user (user.id)}
								<DropdownMenu.Item onclick={() => (selectedUserId = user.id)}>
									{user.name.firstName}
									{user.name.lastName}
								</DropdownMenu.Item>
							{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				{/if}

				<!-- Search -->
				<div class="relative min-w-40 flex-1">
					<Search
						size={13}
						class="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
					/>
					<Input
						bind:value={search}
						placeholder={rightPanelView === 'services' ? m.services_title() : m.services_classes()}
						class="h-8 pl-8 text-xs"
					/>
				</div>

				<!-- Booking URL -->
				<div
					class="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs text-muted-foreground"
				>
					<Avatar.Root class="size-4 text-[9px]">
						<Avatar.Fallback class="bg-primary text-[9px] text-primary-foreground">
							{bookingUrlMember
								? bookingUrlMember.name.firstName[0].toUpperCase()
								: (business?.name?.[0]?.toUpperCase() ?? 'A')}
						</Avatar.Fallback>
					</Avatar.Root>
					<a
						href={bookingUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="max-w-56 truncate hover:text-foreground hover:underline"
					>
						{bookingUrl.replace(/^https?:\/\//, '')}
					</a>
					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								{#snippet child({ props })}
									<button
										type="button"
										onclick={copyBookingUrl}
										class="text-muted-foreground hover:text-foreground"
										{...props}
									>
										<Copy size={12} />
									</button>
								{/snippet}
							</Tooltip.Trigger>
							<Tooltip.Content>{m.services_copy_booking_url()}</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>
				</div>
			</div>

			<!-- Content rows -->
			<div class="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
				{#if rightPanelView === 'services'}
					{#if servicesQuery.isPending || (isRestrictedRole && servicesByCurrentUserQuery.isPending) || (selectedGroupId && servicesByGroupQuery.isPending) || (selectedUserId && servicesByUserQuery.isPending)}
						<div class="flex flex-1 items-center justify-center">
							<p class="text-sm text-muted-foreground">{m.common_loading()}</p>
						</div>
					{:else if selectedGroupId && filteredServices.length === 0}
						<PikslotEmpty
							icon={InfoCircle}
							title={m.services_group_empty_title()}
							description={m.services_group_empty_description()}
							buttonLabel={m.services_assign_services()}
							onclick={() => {
								if (serviceGroupsQuery.isSuccess) {
									editingGroup = serviceGroupsQuery.data?.filter(
										(item) => item.id === selectedGroupId
									)[0];
									editGroupDialogOpen = true;
								}
							}}
						/>
					{:else if isRestrictedRole && filteredServices.length === 0}
						<div class="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
							<InfoCircle size={36} class="text-muted-foreground" />
							<div class="flex flex-col gap-1">
								<p class="text-sm font-medium">{m.services_none_assigned_title()}</p>
								<p class="text-xs text-muted-foreground">
									{m.services_none_assigned_description()}
								</p>
							</div>
						</div>
					{:else if filteredServices.length === 0}
						<div class="flex flex-1 items-center justify-center">
							<p class="text-sm text-muted-foreground">{m.services_none_found()}</p>
						</div>
					{:else}
						{#each filteredServices as service (service.id)}
							{@const serviceMembers = membersByServiceId.get(service.id) ?? []}
							<div
								role="button"
								tabindex="0"
								onclick={() =>
									goto(resolve('/home/services/[serviceId]/edit', { serviceId: service.id }))}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										goto(resolve('/home/services/[serviceId]/edit', { serviceId: service.id }));
									}
								}}
								class={`flex cursor-pointer items-center gap-4 border-b  border-l-4
								px-5 py-3.5 hover:bg-accent/40
								`}
								style:border-left-color={service.colorCode}
							>
								<!-- avatar-->
								<div class="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
									{#if service.serviceAvatar}
										<img
											src={service.serviceAvatar}
											alt={service.title}
											class="max-w-12 rounded-md object-cover"
										/>
									{:else}
										<Adjustments size={16} class="text-muted-foreground" />
									{/if}
								</div>
								<!-- Title + meta -->
								<div class="flex flex-1 flex-col">
									<span class="text-sm font-medium">{service.title}</span>
									<span class="text-xs text-muted-foreground">
										{formatDuration(service.durationInMins)} · {formatCost(
											service.cost / 100,
											business?.locationDetails?.currency ?? ''
										)}
									</span>
								</div>

								<!-- Team members providing this service -->
								{#if serviceMembers.length > 0}
									<Tooltip.Provider delayDuration={150}>
										<div class="flex shrink-0 items-center -space-x-2">
											{#each serviceMembers.slice(0, MAX_VISIBLE_MEMBERS) as member (member.id)}
												<Tooltip.Root>
													<Tooltip.Trigger>
														{#snippet child({ props })}
															<button
																type="button"
																{...props}
																aria-label={m.services_view_member({
																	name: `${member.firstName} ${member.lastName}`
																})}
																onclick={(e) => {
																	e.stopPropagation();
																	openTeamMember(member.id);
																}}
																onkeydown={(e) => e.stopPropagation()}
																class="relative cursor-pointer rounded-full ring-2 ring-background transition-transform hover:z-10 hover:scale-110"
															>
																<Avatar.Root class="size-7 text-[10px]">
																	{#if member.avatarUrl}
																		<Avatar.Image
																			src={member.avatarUrl}
																			alt="{member.firstName} {member.lastName}"
																		/>
																	{/if}
																	<Avatar.Fallback
																		class="bg-primary/10 font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
																	>
																		{(member.firstName[0] ?? '').toUpperCase()}{(
																			member.lastName[0] ?? ''
																		).toUpperCase()}
																	</Avatar.Fallback>
																</Avatar.Root>
															</button>
														{/snippet}
													</Tooltip.Trigger>
													<Tooltip.Content>
														<div class="flex flex-col">
															<span class="font-medium">{member.firstName} {member.lastName}</span>
															{#if member.role}
																<span class="opacity-70">{roleLabel(member.role)}</span>
															{/if}
														</div>
													</Tooltip.Content>
												</Tooltip.Root>
											{/each}
											{#if serviceMembers.length > MAX_VISIBLE_MEMBERS}
												{@const hidden = serviceMembers.slice(MAX_VISIBLE_MEMBERS)}
												<Tooltip.Root>
													<Tooltip.Trigger>
														{#snippet child({ props })}
															<span
																{...props}
																class="relative flex size-7 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-background"
															>
																+{hidden.length}
															</span>
														{/snippet}
													</Tooltip.Trigger>
													<Tooltip.Content>
														<div class="flex flex-col">
															{#each hidden as member (member.id)}
																<span>{member.firstName} {member.lastName}</span>
															{/each}
														</div>
													</Tooltip.Content>
												</Tooltip.Root>
											{/if}
										</div>
									</Tooltip.Provider>
								{/if}

								<!-- More options -->
								<DropdownMenu.Root>
									<DropdownMenu.Trigger>
										{#snippet child({ props })}
											<Button variant="ghost" size="icon-sm" {...props}>
												<DotsVertical size={15} />
											</Button>
										{/snippet}
									</DropdownMenu.Trigger>
									<DropdownMenu.Content align="end" class="w-52">
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={() =>
												goto(resolve('/home/services/[serviceId]/edit', { serviceId: service.id }))}
										>
											<Pencil size={14} class="text-muted-foreground" />
											{m.common_edit()}
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												window.open(`${businessBookingUrl}/service/${service.id}`, '_blank');
											}}
										>
											<ExternalLink size={14} class="text-muted-foreground" />
											{m.common_preview()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item class="cursor-pointer gap-2">
											<Qrcode size={14} class="text-muted-foreground" />
											{m.common_qr_code()}
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												navigator.share?.({ url: `${businessBookingUrl}/service/${service.id}` });
											}}
										>
											<Share size={14} class="text-muted-foreground" />
											{m.common_share()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											closeOnSelect={false}
											onclick={(e) => e.stopPropagation()}
										>
											<EyeOff size={14} class="text-muted-foreground" />
											<span class="flex-1">{m.services_set_hidden()}</span>
											<Switch
												checked={service.isHiddenFromBookingPage}
												onclick={(e: MouseEvent) => e.stopPropagation()}
											/>
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												duplicateService(service);
											}}
										>
											<Copy size={14} class="text-muted-foreground" />
											{m.common_duplicate()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item
											class="cursor-pointer gap-2 text-destructive focus:text-destructive"
											onclick={(e) => {
												e.stopPropagation();
												deleteServiceId = service.id;
												deleteServiceTitle = service.title;
											}}
										>
											<Trash size={14} />
											{m.common_delete()}
										</DropdownMenu.Item>
									</DropdownMenu.Content>
								</DropdownMenu.Root>
							</div>
						{/each}
					{/if}
				{:else}
					<!-- Classes view -->
					{#if classesQuery.isPending || (selectedClassGroupId && classesByGroupQuery.isPending)}
						<div class="flex flex-1 items-center justify-center">
							<p class="text-sm text-muted-foreground">{m.common_loading()}</p>
						</div>
					{:else if selectedClassGroupId && filteredClasses.length === 0}
						<PikslotEmpty
							icon={InfoCircle}
							title={m.services_class_group_empty_title()}
							description={m.services_class_group_empty_description()}
							buttonLabel={m.services_assign_classes()}
							onclick={() => {
								if (classGroupsQuery.isSuccess) {
									editingClassGroup = classGroupsQuery.data?.filter(
										(item) => item.id === selectedClassGroupId
									)[0];
									editClassGroupDialogOpen = true;
								}
							}}
						/>
					{:else if filteredClasses.length === 0}
						<div class="flex flex-1 items-center justify-center">
							<p class="text-sm text-muted-foreground">{m.services_classes_none_found()}</p>
						</div>
					{:else}
						{#each filteredClasses as cls (cls.id)}
							<div
								role="button"
								tabindex="0"
								onclick={() =>
									goto(resolve('/home/services/classes/[classId]/edit', { classId: cls.id }))}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										goto(resolve('/home/services/classes/[classId]/edit', { classId: cls.id }));
									}
								}}
								class="flex cursor-pointer items-center gap-4 border-b px-5 py-3.5 hover:bg-accent/40"
							>
								<!-- Icon -->
								<div class="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
									<School size={16} class="text-muted-foreground" />
								</div>

								<!-- Title + meta -->
								<div class="flex flex-1 flex-col">
									<span class="text-sm font-medium">{cls.title}</span>
									<span class="text-xs text-muted-foreground">
										{formatDuration(cls.durationInMins)} · {formatCost(
											cls.cost / 100,
											business?.locationDetails?.currency ?? ''
										)} · {cls.seats} seats
									</span>
								</div>

								<!-- Copy link -->
								<Button
									variant="outline"
									size="sm"
									class="h-7 gap-1.5 text-xs"
									onclick={(e) => {
										e.stopPropagation();
										navigator.clipboard.writeText(`${businessBookingUrl}/class/${cls.id}`);
									}}
								>
									<Link size={12} />
									{m.common_copy_link()}
								</Button>

								<!-- More options -->
								<DropdownMenu.Root>
									<DropdownMenu.Trigger>
										{#snippet child({ props })}
											<Button variant="ghost" size="icon-sm" {...props}>
												<DotsVertical size={15} />
											</Button>
										{/snippet}
									</DropdownMenu.Trigger>
									<DropdownMenu.Content align="end" class="w-52">
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={() =>
												goto(resolve('/home/services/classes/[classId]/edit', { classId: cls.id }))}
										>
											<Pencil size={14} class="text-muted-foreground" />
											{m.common_edit()}
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												window.open(`${businessBookingUrl}/class/${cls.id}`, '_blank');
											}}
										>
											<ExternalLink size={14} class="text-muted-foreground" />
											{m.common_preview()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item class="cursor-pointer gap-2">
											<Qrcode size={14} class="text-muted-foreground" />
											{m.common_qr_code()}
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												navigator.share?.({ url: `${businessBookingUrl}/class/${cls.id}` });
											}}
										>
											<Share size={14} class="text-muted-foreground" />
											{m.common_share()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											closeOnSelect={false}
											onclick={(e) => e.stopPropagation()}
										>
											<EyeOff size={14} class="text-muted-foreground" />
											<span class="flex-1">{m.services_set_hidden()}</span>
											<Switch
												checked={cls.isHiddenFromBookingPage}
												onclick={(e: MouseEvent) => e.stopPropagation()}
											/>
										</DropdownMenu.Item>
										<DropdownMenu.Item
											class="cursor-pointer gap-2"
											onclick={(e) => {
												e.stopPropagation();
												duplicateClass(cls);
											}}
										>
											<Copy size={14} class="text-muted-foreground" />
											{m.common_duplicate()}
										</DropdownMenu.Item>
										<DropdownMenu.Separator />
										<DropdownMenu.Item
											class="cursor-pointer gap-2 text-destructive focus:text-destructive"
											onclick={(e) => {
												e.stopPropagation();
												deleteClassId = cls.id;
												deleteClassTitle = cls.title;
											}}
										>
											<Trash size={14} />
											{m.common_delete()}
										</DropdownMenu.Item>
									</DropdownMenu.Content>
								</DropdownMenu.Root>
							</div>
						{/each}
					{/if}
				{/if}
			</div>
		</div>
	</div>
{/if}
