<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { roleLabel } from '$lib/i18n/roles';
	import BrandBackdrop from '$lib/components/brand-backdrop.svelte';
	import { brandSurfaceClass } from '$lib/brand/brand';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { ConfirmDialog, NoticeDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import {
		describeUpcomingBookings,
		upcomingBookingsBlockingDelete
	} from '../../api/common/has.upcoming.bookings';
	import DotsVertical from '@tabler/icons-svelte/icons/dots-vertical';
	import Ban from '@tabler/icons-svelte/icons/ban';
	import UserCheck from '@tabler/icons-svelte/icons/user-check';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import MailForward from '@tabler/icons-svelte/icons/mail-forward';
	import Pencil from '@tabler/icons-svelte/icons/pencil';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import ArrowLeft from '@tabler/icons-svelte/icons/arrow-left';
	import Search from '@tabler/icons-svelte/icons/search';
	import InviteTeamMemberDialog from './dialog/invite-team-member-dialog.svelte';
	import EditTeamMemberDialog from './dialog/edit-team-member-dialog.svelte';
	import SuspendTeamMemberDialog from './dialog/suspend-team-member-dialog.svelte';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { getUsersInsideBusinessQueryOptions } from '../../api/user/get.users.inside.business.query';
	import { deleteUserMutationOptions } from '../../api/user/delete.user.mutation';
	import { unbanUserMutationOptions } from '../../api/user/unban.user.mutation';
	import { resendInviteMutationOptions } from '../../api/user/resend.invite.mutation';
	import { canManageTeamMember } from '$utils/team-permissions';
	import { toast } from 'svelte-sonner';
	import { authStore } from '$stores/auth.svelte';
	import { businessStore } from '$stores/business.svelte';
	import AboutTab from './tabs/about.svelte';
	import IntegrationsTab from './tabs/integrations.svelte';
	import ServicesTab from './tabs/services.svelte';
	import WorkingHoursTab from './tabs/working-hours.svelte';
	import BreaksTab from './tabs/breaks.svelte';
	import TimeOffTab from './tabs/timeoff.svelte';
	import UpdatesTab from './tabs/updates.svelte';
	import SessionsTab from './tabs/sessions.svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';

	let inviteOpen = $state(false);
	let editMemberOpen = $state(false);
	let suspendMemberOpen = $state(false);
	let deleteMemberOpen = $state(false);
	let memberDeleteBlocked = $state(false); // the API refused: the member still has upcoming bookings
	let memberDeleteBlockedDescription = $state('');

	$effect(() => {
		if ($page.url.searchParams.get('invite') === 'true') {
			inviteOpen = true;
			goto(resolve('/home/settings/team'), { replaceState: true, keepFocus: true });
		}
	});

	const usersQuery = createQuery(() => ({
		...getUsersInsideBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const currentUser = $derived(authStore.getPayloadData());
	const currentUserId = $derived(currentUser?.userId);

	const fullName = (m: { name: { firstName: string; lastName: string } }) =>
		`${m.name.firstName} ${m.name.lastName}`;

	// Re-sorted whenever the query refetches: "You" first, everyone else A–Z
	const members = $derived(
		[...(usersQuery.data ?? [])].sort((a, b) => {
			if (a.id === currentUserId) return -1;
			if (b.id === currentUserId) return 1;
			return fullName(a).localeCompare(fullName(b), undefined, { sensitivity: 'base' });
		})
	);

	let search = $state('');
	let selectedId = $state<string | null>(null);
	// Phones show one panel at a time: the list, or the picked member's details
	let showDetailOnMobile = $state(false);

	const selected = $derived(members.find((m) => m.id === selectedId) ?? members[0] ?? null);
	const canManageSelected = $derived(!!selected && canManageTeamMember(currentUser, selected));
	// mirrors User.canUpdateProfile: yourself, or someone below you in your business
	const canEditSelected = $derived(
		!!selected && (selected.id === currentUserId || canManageSelected)
	);
	// assigning services is limited to these roles by the API, even for yourself
	const canManageServicesSelected = $derived(
		canManageSelected ||
			(selected?.id === currentUserId &&
				(['Platform Owner', 'Business Owner', 'Admin'] as const).some(
					(role) => role === currentUser?.role
				))
	);

	const queryClient = useQueryClient();

	const deleteMemberMutation = createMutation(() => ({
		...deleteUserMutationOptions(),
		onSuccess: async (_, { userId }) => {
			const deleted = members.find((m) => m.id === userId);
			deleteMemberOpen = false;
			selectedId = members.find((m) => m.id !== userId)?.id ?? null;
			showDetailOnMobile = false;
			await queryClient.invalidateQueries({
				queryKey: ['users-inside-business', businessStore.selectedBusiness?.id ?? '']
			});
			toast.success(
				deleted
					? m.team_removed_named({ name: `${deleted.name.firstName} ${deleted.name.lastName}` })
					: m.team_removed()
			);
		},
		onError: (error, { userId }) => {
			const upcoming = upcomingBookingsBlockingDelete(error);
			if (!upcoming) {
				toast.error(error.response?.data?.message ?? m.team_delete_failed());
				return;
			}
			const member = members.find((m) => m.id === userId);
			deleteMemberOpen = false;
			memberDeleteBlockedDescription = m.delete_blocked_description({
				name: member ? `${member.name.firstName} ${member.name.lastName}` : '',
				upcoming: describeUpcomingBookings(upcoming)
			});
			memberDeleteBlocked = true;
		}
	}));

	const unbanMemberMutation = createMutation(() => ({
		...unbanUserMutationOptions(),
		onSuccess: async (_, { userId }) => {
			const restored = members.find((m) => m.id === userId);
			await queryClient.invalidateQueries({
				queryKey: ['users-inside-business', businessStore.selectedBusiness?.id ?? '']
			});
			toast.success(
				restored
					? m.team_unsuspended_named({
							name: `${restored.name.firstName} ${restored.name.lastName}`
						})
					: m.team_unsuspended()
			);
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.team_unsuspend_failed());
		}
	}));

	const resendInviteMutation = createMutation(() => ({
		...resendInviteMutationOptions(),
		onSuccess: async (_, { userId }) => {
			const invited = members.find((m) => m.id === userId);
			await queryClient.invalidateQueries({
				queryKey: ['users-inside-business', businessStore.selectedBusiness?.id ?? '']
			});
			toast.success(
				invited ? m.team_invite_sent_to({ email: invited.email }) : m.team_invite_resent()
			);
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? m.team_resend_failed());
		}
	}));

	const filtered = $derived(
		members.filter((m) => fullName(m).toLowerCase().includes(search.toLowerCase()))
	);

	$effect(() => {
		void businessStore.selectedBusiness?.id;
		// ?userId= preselects a member, e.g. when linked from the activity log
		const requestedId = $page.url.searchParams.get('userId');
		const requested = members.find((m) => m.id === requestedId);
		// keep the current pick across refetches (e.g. after an edit) while it still exists
		const current = untrack(() => members.find((m) => m.id === selectedId));
		selectedId = requested?.id ?? current?.id ?? members[0]?.id ?? null;
		if (requested) showDetailOnMobile = true;
	});
</script>

<InviteTeamMemberDialog bind:open={inviteOpen} />
{#if selected}
	<EditTeamMemberDialog
		bind:open={editMemberOpen}
		user={selected}
		businessId={businessStore.selectedBusiness?.id ?? ''}
	/>
	<SuspendTeamMemberDialog
		bind:open={suspendMemberOpen}
		user={selected}
		businessId={businessStore.selectedBusiness?.id ?? ''}
	/>
	<ConfirmDialog
		bind:open={deleteMemberOpen}
		title={m.team_delete_title({ name: `${selected.name.firstName} ${selected.name.lastName}` })}
		description={m.team_delete_description()}
		confirmLabel={m.common_delete()}
		loading={deleteMemberMutation.isPending}
		onConfirm={() => deleteMemberMutation.mutate({ userId: selected.id })}
	/>
	<NoticeDialog
		bind:open={memberDeleteBlocked}
		title={m.delete_blocked_team_member_title()}
		description={memberDeleteBlockedDescription}
	/>
{/if}

<!-- Fills the viewport, so only the member list and the detail tabs scroll, never the page. -->
<div class="flex h-page-fill min-h-0 overflow-hidden">
	<!-- Left: team list -->
	<div
		class="{showDetailOnMobile
			? 'hidden'
			: 'flex'} w-full shrink-0 flex-col overflow-hidden md:flex md:w-64 md:border-r"
	>
		<div class="flex items-center justify-between border-b px-4 py-3">
			<span class="text-sm font-semibold">{m.team_title()}</span>
			<Button
				size="icon-sm"
				class="cursor-pointer rounded-full"
				onclick={() => (inviteOpen = true)}
			>
				<Plus size={16} />
			</Button>
		</div>

		<!-- Search -->
		<div class="px-3 py-2">
			<div class="relative">
				<Search
					size={14}
					class="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
				/>
				<Input bind:value={search} placeholder={m.common_search()} class="pl-8 text-xs" />
			</div>
		</div>

		<!-- Members -->
		<div class="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
			{#if usersQuery.isPending}
				<p class="px-4 py-3 text-xs text-muted-foreground">{m.common_loading()}</p>
			{:else}
				{#each filtered as member (member.id)}
					<button
						type="button"
						onclick={() => {
							selectedId = member.id;
							showDetailOnMobile = true;
						}}
						class="flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent
							{selectedId === member.id ? 'bg-accent' : ''}"
					>
						<div class="relative">
							<Avatar.Root class="size-8 text-xs">
								{#if member.avatarUrl}
									<Avatar.Image
										src={member.avatarUrl}
										alt="{member.name.firstName} {member.name.lastName}"
									/>
								{/if}
								<Avatar.Fallback class="bg-muted font-medium text-foreground">
									{member.name.firstName[0].toUpperCase()}
								</Avatar.Fallback>
							</Avatar.Root>
							<span
								class="absolute right-0 bottom-0 size-2 rounded-full ring-1 ring-background
									{member.status === 'suspended' ? 'bg-muted-foreground' : 'bg-green-500'}"
							></span>
						</div>
						<div class="flex flex-1 flex-col overflow-hidden">
							<span class="truncate text-xs font-medium">
								{member.name.firstName}
								{member.name.lastName}
							</span>
							<span class="truncate text-xs text-muted-foreground">{roleLabel(member.role)}</span>
						</div>
						{#if member.id === currentUserId}
							<Badge variant="secondary" class="shrink-0 text-xs">{m.team_badge_you()}</Badge>
						{:else if member.status === 'suspended'}
							<Badge variant="destructive" class="shrink-0 text-xs"
								>{m.team_status_suspended()}</Badge
							>
						{:else if member.status === 'invited'}
							<Badge variant="outline" class="shrink-0 text-xs">{m.team_status_invited()}</Badge>
						{/if}
					</button>
				{/each}
			{/if}
		</div>
	</div>

	<!-- Right: member detail -->
	<div
		class="{showDetailOnMobile
			? 'flex'
			: 'hidden'} min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:flex"
	>
		<button
			type="button"
			class="flex items-center gap-1.5 px-4 pt-3 text-sm text-muted-foreground hover:text-foreground md:hidden"
			onclick={() => (showDetailOnMobile = false)}
		>
			<ArrowLeft size={16} />
			{m.team_all_members()}
		</button>
		{#if selected}
			<div class="{brandSurfaceClass} h-20 sm:h-24" aria-hidden="true">
				<BrandBackdrop />
			</div>
			<div class="relative flex items-start gap-4 px-4 pb-5 sm:px-6">
				<Avatar.Root class="-mt-10 size-20 shrink-0 bg-background text-xl ring-4 ring-background">
					{#if selected.avatarUrl}
						<Avatar.Image
							src={selected.avatarUrl}
							alt="{selected.name.firstName} {selected.name.lastName}"
						/>
					{/if}
					<Avatar.Fallback
						class="bg-primary/10 font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
					>
						{selected.name.firstName[0].toUpperCase()}
					</Avatar.Fallback>
				</Avatar.Root>
				<div class="flex min-w-0 flex-col gap-0.5 pt-3">
					<span class="text-base font-semibold">
						{selected.name.firstName}
						{selected.name.lastName}
					</span>
					<span class="text-xs text-muted-foreground">@{selected.username}</span>
					{#if selected.status === 'suspended'}
						<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
							<Badge variant="destructive" class="text-xs">{m.team_status_suspended()}</Badge>
							{#if selected.suspendedReason}
								<span class="text-xs text-muted-foreground">{selected.suspendedReason}</span>
							{/if}
						</div>
					{:else if selected.status === 'invited'}
						<div class="mt-1.5 flex flex-wrap items-center gap-1.5">
							<Badge variant="outline" class="text-xs">
								{selected.inviteExpired ? m.team_invite_expired() : m.team_invite_pending()}
							</Badge>
						</div>
					{/if}
				</div>
				<div class="mt-3 ml-auto flex shrink-0 items-center gap-1.5">
					{#if canEditSelected}
						<Button
							variant="outline"
							size="icon-sm"
							aria-label={m.team_edit_profile()}
							onclick={() => (editMemberOpen = true)}
						>
							<Pencil size={16} />
						</Button>
					{/if}
					{#if canManageSelected}
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<Button variant="outline" size="icon-sm" aria-label="More actions" {...props}>
										<DotsVertical size={16} />
									</Button>
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end" class="w-44">
								<!-- pending or expired, each resend replaces the previous link; No Access users never get one -->
								{#if selected.status === 'invited' && selected.role !== 'No Access'}
									<DropdownMenu.Item
										class="cursor-pointer"
										disabled={resendInviteMutation.isPending}
										onclick={() => resendInviteMutation.mutate({ userId: selected.id })}
									>
										<MailForward size={16} />
										{m.team_resend_invite()}
									</DropdownMenu.Item>
								{/if}
								{#if selected.status === 'suspended'}
									<DropdownMenu.Item
										class="cursor-pointer"
										disabled={unbanMemberMutation.isPending}
										onclick={() => unbanMemberMutation.mutate({ userId: selected.id })}
									>
										<UserCheck size={16} />
										{m.team_unsuspend()}
									</DropdownMenu.Item>
								{:else}
									<DropdownMenu.Item
										class="cursor-pointer"
										onclick={() => (suspendMemberOpen = true)}
									>
										<Ban size={16} />
										{m.team_suspend_member()}
									</DropdownMenu.Item>
								{/if}
								<DropdownMenu.Item
									class="cursor-pointer text-destructive focus:text-destructive"
									onclick={() => (deleteMemberOpen = true)}
								>
									<Trash size={16} />
									{m.team_delete_member()}
								</DropdownMenu.Item>
							</DropdownMenu.Content>
						</DropdownMenu.Root>
					{/if}
				</div>
			</div>

			<Tabs.Root value="about" class="flex flex-col">
				<Tabs.List
					variant="line"
					class="h-auto max-w-full justify-start overflow-x-auto overflow-y-hidden rounded-none bg-transparent px-6 pb-0 *:flex-none"
				>
					<Tabs.Trigger
						value="about"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_about()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="integrations"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_integrations()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="services"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.services_title()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="working-hours"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_working_hours()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="breaks"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_breaks()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="time-off"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_time_off()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="updates"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.customers_tab_updates()}
					</Tabs.Trigger>
					<Tabs.Trigger
						value="sessions"
						class="cursor-pointer rounded-none px-3 text-muted-foreground"
					>
						{m.team_tab_sessions()}
					</Tabs.Trigger>
				</Tabs.List>

				<Tabs.Content value="about" class="mt-0">
					<AboutTab user={selected} />
				</Tabs.Content>

				<Tabs.Content value="integrations" class="mt-0">
					<IntegrationsTab />
				</Tabs.Content>

				<Tabs.Content value="services" class="mt-0">
					<ServicesTab
						userId={selected.id}
						businessId={businessStore.selectedBusiness?.id ?? ''}
						readonly={!canManageServicesSelected}
					/>
				</Tabs.Content>

				<Tabs.Content value="working-hours" class="mt-0">
					<WorkingHoursTab
						userWorkingHours={selected.userWorkingHours}
						userId={selected.id}
						readonly={!canEditSelected}
					/>
				</Tabs.Content>

				<Tabs.Content value="breaks" class="mt-0">
					<BreaksTab
						userWorkingHours={selected.userWorkingHours}
						userId={selected.id}
						businessId={businessStore.selectedBusiness?.id ?? ''}
						readonly={!canEditSelected}
					/>
				</Tabs.Content>

				<Tabs.Content value="time-off" class="mt-0">
					<TimeOffTab
						userId={selected.id}
						businessId={businessStore.selectedBusiness?.id ?? ''}
						readonly={!canEditSelected}
					/>
				</Tabs.Content>

				<Tabs.Content value="updates" class="mt-0">
					<UpdatesTab />
				</Tabs.Content>

				<Tabs.Content value="sessions" class="mt-0">
					<SessionsTab userId={selected.id} />
				</Tabs.Content>
			</Tabs.Root>
		{:else}
			<div class="flex flex-1 items-center justify-center text-xs text-muted-foreground">
				{m.team_select_prompt()}
			</div>
		{/if}
	</div>
</div>
