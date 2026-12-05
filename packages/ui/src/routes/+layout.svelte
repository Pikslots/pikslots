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
	import { connectSocket } from '$lib/realtime/socket';
	import { setNotificationSoundPreferences } from '$lib/realtime/notification-sound';
	import { getUserProfile } from '../modules/api/user/get.user.profile.query';
	import { notificationsStore } from '$stores/notifications.svelte';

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
		getCurrentSession()
			.then((session) => {
				authStore.setSession(session);
				connectSocket();
				getUserProfile()
					.then((profile) => setNotificationSoundPreferences(profile.notificationPreferences))
					.catch(() => {});
				notificationsStore.loadNotifications().catch(() => {});
			})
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
