<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { page } from '$app/stores';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';

	import type { UserRole } from '@pikslots/shared';

	import BuildingStore from '@tabler/icons-svelte/icons/building-store';
	import User from '@tabler/icons-svelte/icons/user';
	import Users from '@tabler/icons-svelte/icons/users';
	import AdjustmentsHorizontal from '@tabler/icons-svelte/icons/adjustments-horizontal';
	import CalendarCog from '@tabler/icons-svelte/icons/calendar-cog';
	import Bell from '@tabler/icons-svelte/icons/bell';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import LayoutSidebarLeftCollapse from '@tabler/icons-svelte/icons/layout-sidebar-left-collapse';
	import Lock from '@tabler/icons-svelte/icons/lock';
	import Logs from '@tabler/icons-svelte/icons/logs';
	import Star from '@tabler/icons-svelte/icons/star';
	import Cash from '@tabler/icons-svelte/icons/cash';
	import { settingsStore } from '$stores/settings.svelte.js';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import { authStore } from '$stores/auth.svelte';
	import { m } from '$lib/paraglide/messages';

	let { inSheet = false }: { inSheet?: boolean } = $props();

	type SubItem = { roles?: UserRole[]; label: string; href: ResolvedPathname };

	type MenuItem = {
		// Stable key for list rendering and the open/closed state; labels are translated
		id: string;
		label: string;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon: any;
		href?: ResolvedPathname | '#';
		activePrefix?: string;
		children?: SubItem[];
		roles?: UserRole[];
	};

	type MenuGroup = {
		label?: string;
		items: MenuItem[];
	};

	const currentUserRole = $derived(authStore.getPayloadData());
	const privilegedRoles: UserRole[] = ['Platform Owner', 'Business Owner', 'Admin'];

	const menuGroups: MenuGroup[] = $derived([
		{
			items: [
				currentUserRole?.role === 'Standard' || currentUserRole?.role === 'Enhanced'
					? {
							id: 'brand',
							label: m.settings_your_brand(),
							icon: BuildingStore,
							href: resolve('/home/settings/your-brand')
						}
					: {
							id: 'brand',
							label: m.settings_your_brand(),
							icon: BuildingStore,
							activePrefix: '/home/settings/brand',
							roles: privilegedRoles,
							children: [
								{
									label: m.settings_brand_details(),
									href: resolve('/home/settings/brand/brand-details')
								},
								{
									label: m.settings_appearance(),
									href: resolve('/home/settings/brand/appearance')
								},
								{
									label: m.settings_contact_details(),
									href: resolve('/home/settings/brand/contact')
								},
								{ label: m.settings_location(), href: resolve('/home/settings/brand/location') },
								{
									label: m.settings_business_hours(),
									href: resolve('/home/settings/brand/business-hours')
								},
								{ label: m.settings_your_links(), href: resolve('/home/settings/brand/links') }
							]
						},
				{
					id: 'profile',
					label: m.settings_your_profile(),
					icon: User,
					href: resolve('/home/settings/profile')
				},
				{
					id: 'team',
					label: m.settings_your_team(),
					icon: Users,
					href: resolve('/home/settings/team'),
					roles: privilegedRoles
				},
				{
					id: 'general',
					label: m.settings_general(),
					icon: AdjustmentsHorizontal,
					href: resolve('/home/settings/general'),
					roles: privilegedRoles
				}
			]
		},
		{
			label: m.nav_manage(),
			items: [
				{
					id: 'booking-preferences',
					label: m.settings_booking_preferences(),
					icon: CalendarCog,
					activePrefix: '/home/settings/booking-preferences',
					roles: privilegedRoles,
					children: [
						{
							label: m.settings_booking_policies(),
							href: resolve('/home/settings/booking-preferences/booking-policies')
						},
						{
							label: m.settings_booking_setup(),
							href: resolve('/home/settings/booking-preferences/booking-setup')
						},
						{
							label: m.settings_customization(),
							href: resolve('/home/settings/booking-preferences/customization')
						},
						{
							label: m.settings_booking_page_visibility(),
							href: resolve('/home/settings/booking-preferences/booking-page-visibility')
						}
					]
				},
				// { label: 'Your branded app', icon: DeviceMobile, href: '#' },
				{
					id: 'payments',
					label: m.settings_payments(),
					icon: Cash,
					activePrefix: '/home/settings/payments',
					roles: privilegedRoles,
					children: [
						{
							label: m.payments_booking_page_title(),
							href: resolve('/home/settings/payments/booking-page-payments')
						},
						{
							label: m.payments_history_title(),
							href: resolve('/home/settings/payments/payments-history')
						}
					]
				},
				// {
				// 	label: 'Reports',
				// 	icon: ChartBar,
				// 	href: resolve('/home/settings/reports'),
				// 	roles: privilegedRoles
				// },
				// { label: 'Billing', icon: CreditCard, href: '#', roles: privilegedRoles },
				{
					id: 'notifications',
					label: m.nav_notifications(),
					icon: Bell,
					activePrefix: '/home/settings/notifications',
					children: [
						{
							label: m.settings_your_notifications(),
							href: resolve('/home/settings/notifications/your-notifications')
						},
						{
							roles: privilegedRoles,
							label: m.settings_team_notifications(),
							href: resolve('/home/settings/notifications/team-notifications')
						},
						{
							roles: privilegedRoles,
							label: m.settings_customer_notifications(),
							href: resolve('/home/settings/notifications/customer-notifications')
						},
						{
							roles: privilegedRoles,
							label: m.settings_customization(),
							href: resolve('/home/settings/notifications/customization')
						}
					]
				},
				{
					id: 'reviews',
					label: m.reviews_title(),
					icon: Star,
					href: resolve('/home/settings/reviews'),
					roles: privilegedRoles
				},
				{
					id: 'logs',
					label: m.settings_activity_logs(),
					icon: Logs,
					href: resolve('/home/settings/logs'),
					roles: privilegedRoles
				},
				{
					id: 'security',
					label: m.security_title(),
					icon: Lock,
					href: resolve('/home/settings/security')
				}
			]
		}
	]);

	let openState = $state<Record<string, boolean>>({
		brand: $page.url.pathname.startsWith('/home/settings/brand'),
		'booking-preferences': $page.url.pathname.startsWith('/home/settings/booking-preferences'),
		payments: $page.url.pathname.startsWith('/home/settings/payments'),
		notifications: $page.url.pathname.startsWith('/home/settings/notifications')
	});

	$effect(() => {
		const path = $page.url.pathname;
		if (path.startsWith('/home/settings/brand')) openState['brand'] = true;
		if (path.startsWith('/home/settings/booking-preferences'))
			openState['booking-preferences'] = true;
		if (path.startsWith('/home/settings/payments')) openState['payments'] = true;
		if (path.startsWith('/home/settings/notifications')) openState['notifications'] = true;
	});

	function isItemActive(item: MenuItem): boolean {
		if (item.activePrefix) return $page.url.pathname.startsWith(item.activePrefix);
		if (item.href && item.href !== '#') return $page.url.pathname === item.href;
		return false;
	}

	function isItemAllowed(item: MenuItem | SubItem): boolean {
		if (!currentUserRole) return false;
		if (!item.roles) return true;
		return item.roles.includes(currentUserRole.role);
	}

	const filteredMenuGroups = $derived(
		menuGroups
			.map((group) => ({
				...group,
				items: group.items.filter((item) => isItemAllowed(item))
			}))
			.filter((group) => group.items.length > 0)
	);
</script>

<aside
	class="flex shrink-0 flex-col bg-sidebar text-sidebar-foreground {inSheet
		? 'h-full w-full'
		: 'h-svh w-64 border-r border-l'}"
>
	<div
		class="flex shrink-0 items-center gap-2 border-b px-4 py-3"
		style="height: var(--header-height)"
	>
		{#if !inSheet}
			<button
				onclick={() => settingsStore.toggle()}
				class="-ms-1 inline-flex size-7 items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
			>
				<LayoutSidebarLeftCollapse size={18} />
			</button>
		{/if}
		<span class="text-sm font-semibold">{m.nav_settings()}</span>
	</div>

	<ScrollArea class="min-h-0 flex-1">
		<div class="flex flex-col gap-1 py-2">
			{#each filteredMenuGroups as group, groupIndex (groupIndex)}
				<Sidebar.Group>
					{#if group.label}
						<Sidebar.GroupLabel>{group.label}</Sidebar.GroupLabel>
					{/if}
					<Sidebar.Menu>
						{#each group.items as item (item.id)}
							<Sidebar.MenuItem>
								{#if item.children}
									<Sidebar.MenuButton
										isActive={isItemActive(item)}
										onclick={() => (openState[item.id] = !openState[item.id])}
									>
										<item.icon />
										<span>{item.label}</span>
										<ChevronDown
											class="ml-auto transition-transform duration-200 {openState[item.id]
												? 'rotate-180'
												: ''}"
										/>
									</Sidebar.MenuButton>
									{#if openState[item.id]}
										<Sidebar.MenuSub>
											{#each item.children.filter(isItemAllowed) as sub (sub.href)}
												<Sidebar.MenuSubItem>
													<Sidebar.MenuSubButton isActive={$page.url.pathname === sub.href}>
														{#snippet child({ props })}
															<a href={sub.href} {...props}>{sub.label}</a>
														{/snippet}
													</Sidebar.MenuSubButton>
												</Sidebar.MenuSubItem>
											{/each}
										</Sidebar.MenuSub>
									{/if}
								{:else}
									<Sidebar.MenuButton isActive={isItemActive(item)}>
										{#snippet child({ props })}
											{#if item.href && item.href !== '#'}
												<a href={item.href} {...props}>
													<item.icon /><span>{item.label}</span>
												</a>
											{:else}
												<a {...props} style="cursor:not-allowed; opacity: 60%;">
													<item.icon /><span>{item.label}</span>
												</a>
											{/if}
										{/snippet}
									</Sidebar.MenuButton>
								{/if}
							</Sidebar.MenuItem>
						{/each}
					</Sidebar.Menu>
				</Sidebar.Group>
			{/each}
		</div>
	</ScrollArea>
</aside>
