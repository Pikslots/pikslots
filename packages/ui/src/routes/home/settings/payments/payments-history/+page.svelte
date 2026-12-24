<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import PaymentsOverview from '../../../../../modules/payments/payments-overview.svelte';
	import { authStore } from '$stores/auth.svelte';
	import { routeRolesGuard } from '$utils/routes.roles.guard';

	let currentUserData = $derived(authStore.getPayloadData() ?? null);
</script>

{#if routeRolesGuard(['Platform Owner', 'Business Owner', 'Admin'], currentUserData?.role ?? null)}
	<PaymentsOverview title={m.payments_history_title()} showSettingsLink={false} />
{/if}
