<script lang="ts">
	import type { Icon } from '@tabler/icons-svelte';
	import type { ResolvedPathname } from '$app/types';

	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { page } from '$app/stores';
	import { settingsStore } from '$stores/settings.svelte';
	import { m } from '$lib/paraglide/messages';
	import { activeNavUrl } from '../../nav-menu/active-nav';

	let { items }: { items: { name: string; url: ResolvedPathname; icon: Icon }[] } = $props();

	// const sidebar = Sidebar.useSidebar();

	// Pages with no item of their own, such as Settings and Notifications, highlight nothing here
	const activeUrl = $derived(
		activeNavUrl(
			$page.url.pathname,
			items.map((item) => item.url)
		)
	);

	function isActive(url: string): boolean {
		return url === activeUrl;
	}
</script>

<Sidebar.Group class="group-data-[collapsible=icon]:hidden">
	<Sidebar.GroupLabel>{m.nav_manage()}</Sidebar.GroupLabel>
	<Sidebar.Menu>
		{#each items as item (item.url)}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton isActive={isActive(item.url)}>
					{#snippet child({ props })}
						<a {...props} href={item.url} onclick={() => settingsStore.close()}>
							<item.icon />
							<span>{item.name}</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		{/each}
	</Sidebar.Menu>
</Sidebar.Group>
