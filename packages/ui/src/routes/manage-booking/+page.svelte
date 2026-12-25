<script lang="ts">
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getBusinessSlugFromHost, isAppHost } from '$utils/tenant-host';
	import CustomerManageBookingPage from '../../modules/public-booking/customer-manage-booking/customer-manage-booking-page.svelte';

	const host = browser ? window.location.hostname : '';
	const businessSlug = $derived(getBusinessSlugFromHost(host));
	const appHost = $derived(isAppHost(host));

	// "Manage booking" links only exist on a business's own booking host.
	$effect(() => {
		if (browser && appHost) goto(resolve('/home'));
		else if (browser && !businessSlug) goto(resolve('/'));
	});
</script>

{#if businessSlug}
	<CustomerManageBookingPage slug={businessSlug} token={page.url.searchParams.get('token') ?? ''} />
{/if}
