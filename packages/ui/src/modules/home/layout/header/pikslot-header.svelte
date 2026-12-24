<script lang="ts">
	import { Separator } from '$lib/components/ui/separator/index.js';
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import type { UserRole } from '@pikslots/shared';
	import { authStore } from '$stores/auth.svelte';
	import { quickActions } from '../../nav-menu/quick-actions';
	import { settingsStore } from '$stores/settings.svelte.js';
	import AdjustmentsHorizontal from '@tabler/icons-svelte/icons/adjustments-horizontal';
	import { m } from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';

	const inSettings = $derived($page.url.pathname.startsWith('/home/settings'));

	// Titles are keyed by the last URL segment
	const pageTitles: Record<string, () => string> = {
		home: m.nav_home,
		bookings: m.nav_bookings,
		services: m.nav_services,
		customers: m.nav_customers,
		payments: m.nav_payments,
		integrations: m.nav_integrations,
		notifications: m.nav_notifications,
		settings: m.nav_settings,
		new: m.page_title_new,
		edit: m.page_title_edit,
		'your-brand': m.settings_your_brand,
		'brand-details': m.settings_brand_details,
		appearance: m.settings_appearance,
		contact: m.page_title_contact,
		location: m.settings_location,
		'business-hours': m.settings_business_hours,
		links: m.page_title_links,
		profile: m.page_title_profile,
		team: m.page_title_team,
		general: m.settings_general,
		'booking-policies': m.settings_booking_policies,
		'booking-setup': m.settings_booking_setup,
		customization: m.settings_customization,
		'booking-page-visibility': m.settings_booking_page_visibility,
		'your-notifications': m.settings_your_notifications,
		'team-notifications': m.settings_team_notifications,
		'customer-notifications': m.settings_customer_notifications,
		logs: m.page_title_logs,
		'booking-page-payments': m.page_title_booking_page_payments,
		'payments-history': m.page_title_payments_history,
		reports: m.page_title_reports,
		reviews: m.page_title_reviews,
		security: m.page_title_security
	};

	const pageTitle = $derived.by(() => {
		const segments = $page.url.pathname.split('/').filter(Boolean);
		if (segments[1] === 'notifications' && segments.length > 2) return m.header_notification();
		const segment = segments.pop();
		if (!segment) return m.nav_home();
		return pageTitles[segment]?.() ?? segment.replace(/-/g, ' ');
	});

	const currentUserRole = $derived(authStore.getPayloadData());

	function isItemAllowed(roles: UserRole[] | null): boolean {
		if (!currentUserRole) return false;
		if (!roles) return true;
		return roles.includes(currentUserRole.role);
	}

	const mainOptions = $derived(quickActions.filter((item) => isItemAllowed(item?.roles ?? null)));
</script>

<header
	class="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur-md transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)"
>
	<div class="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
		<Sidebar.Trigger class="-ms-1" />
		<Separator orientation="vertical" class="mx-2 data-[orientation=vertical]:h-4" />
		<!-- Title Case is an English convention; other languages keep the message's own casing -->
		<h1
			class={[
				'truncate text-base font-semibold tracking-tight',
				getLocale() === 'en' && 'capitalize'
			]}
		>
			{pageTitle}
		</h1>

		{#if inSettings}
			<Button
				variant="outline"
				size="sm"
				class="ml-2 md:hidden"
				onclick={() => (settingsStore.mobileOpen = true)}
			>
				<AdjustmentsHorizontal class="size-4" />
				{m.header_menu()}
			</Button>
		{/if}

		<div class="ml-auto">
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							class="size-10 rounded-full shadow-md shadow-primary/30 transition-transform hover:scale-105 hover:bg-primary/90 focus-visible:ring-0 focus-visible:ring-offset-0"
							{...props}
						>
							<Plus size={16} class="size-4" />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-48">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- some of these action routes (bookings/new, settings/team/invite, customers/new) aren't built yet, so resolve() can't type-check them -->
					{#each mainOptions as action (action.href)}
						<DropdownMenu.Item class="cursor-pointer gap-2.5" onclick={() => goto(action.href)}>
							<action.icon size={15} class="text-muted-foreground" />
							{action.label}
						</DropdownMenu.Item>
					{/each}
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
	</div>
</header>
