<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import appIcon from '$lib/assets/app-icon.svg';
	import { themeStore } from '$stores/theme.svelte.js';
	import { authStore } from '$stores/auth.svelte.js';
	import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query';
	import { Toaster } from 'svelte-sonner';
	import { getCurrentSession } from '../modules/api/session/get.current.session.query';
	import { browser } from '$app/environment';
	import { getLocale } from '$lib/paraglide/runtime';

	let { children } = $props();

	const query = new QueryClient({
		defaultOptions: {
			queries: {
				enabled: browser,
				staleTime: 0,
				gcTime: 0,
				refetchOnWindowFocus: false
			},
			mutations: {
				gcTime: 0
			}
		}
	});

	$effect(() => {
		themeStore.init();
		document.documentElement.lang = getLocale();
		// Team notifications (the socket, toasts and sound) are set up in the dashboard layout, so
		// a signed-in team member doesn't get them on public pages such as the booking page
		getCurrentSession()
			.then((session) => authStore.setSession(session))
			.catch(() => {})
			.finally(() => authStore.setInitialized());
	});
</script>

<svelte:head>
	<title>Pikslots</title>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href={appIcon} />
	<meta name="theme-color" content="#432dd7" />
</svelte:head>
<Toaster position="top-right" title="Notification" theme={themeStore.current} richColors={true} />
<QueryClientProvider client={query}
	>{@render children()}
	<!-- <SvelteQueryDevtools /> -->
</QueryClientProvider>
