<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { formatIsoInTimezone } from '@pikslots/datetime';
	import type { BookingItemResponse } from '@pikslots/shared';
	import { businessStore } from '$stores/business.svelte';
	import { getBookingsByBusinessForCustomerQueryOptions } from '../../api/booking/get.bookings.by.business.for.customer.query';
	import { getUsersInsideBusinessQueryOptions } from '../../api/user/get.users.inside.business.query';
	import { LABEL_COLORS } from '../../bookings/components/labels';
	import type { FullCustomerModel } from '../../api/customer/models/customer-model';

	let { customer }: { customer: FullCustomerModel } = $props();

	const businessId = $derived(businessStore.selectedBusiness?.id ?? '');
	const timezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone ||
			Intl.DateTimeFormat().resolvedOptions().timeZone
	);

	const bookingsQuery = createQuery(() =>
		getBookingsByBusinessForCustomerQueryOptions(businessId, customer.id)
	);
	const usersQuery = createQuery(() => getUsersInsideBusinessQueryOptions(businessId));

	const users = $derived(usersQuery.data ?? []);
	const bookings = $derived(bookingsQuery.data ?? []);

	// Snapshot "now" once per render; the tab is not expected to tick live.
	const now = Date.now();

	const sortedBookings = $derived(
		[...bookings].sort(
			(a, b) => new Date(a.bookingStartTime).getTime() - new Date(b.bookingStartTime).getTime()
		)
	);
	const upcomingBookings = $derived(
		sortedBookings.filter((b) => new Date(b.bookingEndTime).getTime() >= now)
	);
	const pastBookings = $derived(
		sortedBookings.filter((b) => new Date(b.bookingEndTime).getTime() < now).reverse()
	);

	function formatDate(iso: string): string {
		return formatIsoInTimezone(iso, timezone, 'EEE, d MMM yyyy');
	}

	function formatTime(iso: string): string {
		return formatIsoInTimezone(iso, timezone, 'h:mm a');
	}

	function teamMemberName(userId: string | null): string {
		if (!userId) return 'Unassigned';
		const user = users.find((u) => u.id === userId);
		return user ? `${user.name.firstName} ${user.name.lastName}` : 'Unknown';
	}
</script>

{#snippet appointmentRow(booking: BookingItemResponse)}
	{@const cancelled = booking.label === 'Cancelled'}
	<div class="flex items-start gap-3 px-3 py-3">
		<span
			class="mt-1.5 size-2 shrink-0 rounded-full"
			style="background-color: {booking.serviceSnapshot.colorCode || 'var(--primary)'}"
		></span>
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-2">
				<span
					class="truncate text-sm font-medium"
					class:line-through={cancelled}
					class:opacity-60={cancelled}
				>
					{booking.serviceSnapshot.title}
				</span>
				{#if booking.label}
					<span
						class="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium"
						style="border-color: {LABEL_COLORS[booking.label] ?? 'var(--border)'}"
					>
						<span
							class="size-1.5 rounded-full"
							style="background-color: {LABEL_COLORS[booking.label] ?? 'var(--primary)'}"
						></span>
						{booking.label}
					</span>
				{/if}
			</div>
			<p
				class="mt-0.5 text-xs text-muted-foreground"
				class:line-through={cancelled}
				class:opacity-60={cancelled}
			>
				{formatDate(booking.bookingStartTime)} · {formatTime(booking.bookingStartTime)} –
				{formatTime(booking.bookingEndTime)}
			</p>
			<p class="mt-0.5 text-xs text-muted-foreground">
				{teamMemberName(booking.userId)}
			</p>
		</div>
	</div>
{/snippet}

{#if bookingsQuery.isPending}
	<p class="text-sm text-muted-foreground">Loading appointments…</p>
{:else if bookingsQuery.isError}
	<p class="text-sm text-destructive">Could not load appointments.</p>
{:else if bookings.length === 0}
	<p class="text-sm text-muted-foreground">No appointments yet.</p>
{:else}
	<div class="flex flex-col gap-6">
		{#if upcomingBookings.length > 0}
			<section>
				<h3 class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
					Upcoming
				</h3>
				<div class="divide-y border">
					{#each upcomingBookings as booking (booking.id)}
						{@render appointmentRow(booking)}
					{/each}
				</div>
			</section>
		{/if}

		{#if pastBookings.length > 0}
			<section>
				<h3 class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
					Past
				</h3>
				<div class="divide-y border">
					{#each pastBookings as booking (booking.id)}
						{@render appointmentRow(booking)}
					{/each}
				</div>
			</section>
		{/if}
	</div>
{/if}
