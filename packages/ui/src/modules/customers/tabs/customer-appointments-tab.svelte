<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { formatInTimeZone } from '$lib/i18n/locale';
	import { createQuery } from '@tanstack/svelte-query';
	import { formatIsoInTimezone } from '@pikslots/datetime';
	import type { BookingItemResponse, ClassSessionResponse } from '@pikslots/shared';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import { businessStore } from '$stores/business.svelte';
	import { getBookingsByBusinessForCustomerQueryOptions } from '../../api/booking/get.bookings.by.business.for.customer.query';
	import { getUsersInsideBusinessQueryOptions } from '../../api/user/get.users.inside.business.query';
	import { LABEL_COLORS, labelText } from '../../bookings/components/labels';
	import {
		BOOKING_STATUS_COLORS,
		bookingStatusFreesSlot,
		bookingCancelledByText,
		bookingStatusText
	} from '../../bookings/components/statuses';
	import type { FullCustomerModel } from '../../api/customer/models/customer-model';
	import ViewBookingDialog, { type BookingEvent } from '../../bookings/dialogs/view.booking.svelte';
	import ViewClassSessionDialog from '../../bookings/dialogs/view.class.session.svelte';
	import BookingPaymentStatusBadge from '../../payments/components/booking-payment-status-badge.svelte';
	import { getClassSessionsByCustomerQueryOptions } from '../../api/class-session/class.session.queries';

	let { customer }: { customer: FullCustomerModel } = $props();

	/** A service booking or a class session the customer is a guest on, shown in one list. */
	type Appointment = {
		id: string;
		start: string;
		end: string;
		title: string;
		color: string;
		label: string | null; // a class session's free-text label; null for a booking, which has a status
		userId: string | null;
		booking?: BookingItemResponse;
		session?: ClassSessionResponse;
	};
	type DayGroup = { key: string; iso: string; isToday: boolean; bookings: Appointment[] };

	const businessId = $derived(businessStore.selectedBusiness?.id ?? '');
	const timezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone ||
			Intl.DateTimeFormat().resolvedOptions().timeZone
	);

	const bookingsQuery = createQuery(() =>
		getBookingsByBusinessForCustomerQueryOptions(businessId, customer.id)
	);
	const classSessionsQuery = createQuery(() =>
		getClassSessionsByCustomerQueryOptions(businessId, customer.id)
	);
	const usersQuery = createQuery(() => getUsersInsideBusinessQueryOptions(businessId));

	const users = $derived(usersQuery.data ?? []);
	const bookings = $derived<Appointment[]>([
		...(bookingsQuery.data ?? []).map((booking) => ({
			id: booking.id,
			start: booking.bookingStartTime,
			end: booking.bookingEndTime,
			title: booking.serviceSnapshot.title,
			color: booking.serviceSnapshot.colorCode,
			label: null,
			userId: booking.userId,
			booking
		})),
		...(classSessionsQuery.data ?? []).map((session) => ({
			id: session.id,
			start: session.startTime,
			end: session.endTime,
			title: `${session.title} (${session.guestCount}/${session.seats})`,
			color: session.colorCode,
			label: session.label,
			userId: session.userId,
			session
		}))
	]);

	// Snapshot "now" once; the tab is not expected to tick live.
	const nowIso = new Date().toISOString();
	const todayKey = $derived(dayKey(nowIso));
	const currentYear = $derived(year(nowIso));

	// Bookings grouped by calendar day (business timezone), oldest first,
	// with a "today" row always present so the list has a visible anchor.
	const dayGroups = $derived.by<DayGroup[]>(() => {
		const sorted = [...bookings].sort(
			(a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
		);
		const groups = new Map<string, DayGroup>();
		for (const booking of sorted) {
			const key = dayKey(booking.start);
			const group = groups.get(key);
			if (group) group.bookings.push(booking);
			else
				groups.set(key, {
					key,
					iso: booking.start,
					isToday: key === todayKey,
					bookings: [booking]
				});
		}
		if (!groups.has(todayKey)) {
			groups.set(todayKey, { key: todayKey, iso: nowIso, isToday: true, bookings: [] });
		}
		return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
	});

	// ── View / edit / delete dialog (same one the calendar opens) ───────────────
	let dialogOpen = $state(false);
	let selectedBooking = $state<BookingEvent | null>(null);
	let classSessionDialogOpen = $state(false);
	let selectedClassSessionId = $state<string | null>(null);

	function openAppointment(item: Appointment) {
		if (item.booking) {
			openBooking(item.booking);
		} else if (item.session) {
			selectedClassSessionId = item.session.id;
			classSessionDialogOpen = true;
		}
	}

	const getUserRole = (userId: string) => users.find((u) => u.id === userId)?.role ?? '';

	function openBooking(booking: BookingItemResponse) {
		const start = new Date(booking.bookingStartTime);
		const end = new Date(booking.bookingEndTime);
		selectedBooking = {
			id: booking.id,
			title: booking.serviceSnapshot.title,
			start,
			end,
			durationMins: (end.getTime() - start.getTime()) / (1000 * 60),
			host: teamMember(booking.userId).name,
			guests: [{ name: `${customer.firstName} ${customer.lastName}` }],
			bookingId: booking.bookingId,
			source: m.bookings_source_web_app(),
			color: booking.serviceSnapshot.colorCode || '#0d9488',
			status: booking.status,
			cancelledBy: cancelledByText(booking) || undefined,
			cancelledAt: booking.cancellation ? new Date(booking.cancellation.at) : undefined,
			notes: booking.notes ?? undefined,
			customFieldAnswers: booking.customFieldAnswers,
			paymentStatus: booking.paymentStatus ?? null,
			serviceId: booking.serviceId,
			customerId: booking.customerId,
			userId: booking.userId ?? '',
			serviceSnapshot: booking.serviceSnapshot
		};
		dialogOpen = true;
	}

	function dayKey(iso: string): string {
		return formatIsoInTimezone(iso, timezone, 'yyyy-MM-dd');
	}

	function year(iso: string): string {
		return formatIsoInTimezone(iso, timezone, 'yyyy');
	}

	function display(iso: string, options: Intl.DateTimeFormatOptions): string {
		return formatInTimeZone(iso, timezone, options);
	}

	const TIME: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };

	/** "Cancelled by ..." for a cancelled booking; empty when who cancelled it wasn't recorded. */
	function cancelledByText(booking: BookingItemResponse): string {
		return bookingCancelledByText(booking.cancellation, (userId) =>
			users.some((u) => u.id === userId) ? teamMember(userId).name : undefined
		);
	}

	function teamMember(userId: string | null): { name: string; initial: string } {
		if (!userId) return { name: m.customers_unassigned(), initial: '?' };
		const user = users.find((u) => u.id === userId);
		if (!user) return { name: m.common_unknown(), initial: '?' };
		return {
			name: `${user.name.firstName} ${user.name.lastName}`,
			initial: user.name.firstName.charAt(0).toUpperCase()
		};
	}
</script>

{#snippet dateCell(group: DayGroup)}
	<div class="flex w-28 shrink-0 items-center gap-2 text-sm">
		<span
			class="inline-flex size-6 items-center justify-center text-sm {group.isToday
				? 'rounded-md bg-foreground font-medium text-background'
				: ''}"
		>
			{display(group.iso, { day: 'numeric' })}
		</span>
		<span>
			{display(group.iso, { month: 'short' })}, {display(group.iso, { weekday: 'short' })}
			{#if year(group.iso) !== currentYear}
				<span class="text-xs text-muted-foreground">{year(group.iso)}</span>
			{/if}
		</span>
	</div>
{/snippet}

{#snippet appointmentRow(group: DayGroup, booking: Appointment, showDate: boolean)}
	{@const status = booking.booking?.status}
	{@const cancelled = status ? bookingStatusFreesSlot(status) : booking.label === 'Cancelled'}
	{@const member = teamMember(booking.userId)}
	<button
		type="button"
		onclick={() => openAppointment(booking)}
		class="flex w-full cursor-pointer items-center gap-4 border-b px-1 py-4 text-left transition-colors last:border-b-0 hover:bg-muted/50"
	>
		{#if showDate}
			{@render dateCell(group)}
		{:else}
			<div class="w-28 shrink-0"></div>
		{/if}

		<div
			class="w-36 shrink-0 text-right text-sm text-muted-foreground tabular-nums"
			class:line-through={cancelled}
		>
			{display(booking.start, TIME)} – {display(booking.end, TIME)}
		</div>

		<div class="flex min-w-0 flex-1 items-center gap-3 pl-6">
			<span
				class="size-3.5 shrink-0 rounded-full"
				style="background-color: {booking.color || 'var(--muted-foreground)'}"
			></span>
			<p class="truncate text-sm" class:line-through={cancelled} class:opacity-60={cancelled}>
				<span class="font-medium">{customer.firstName} {customer.lastName}</span>
				<span class="text-muted-foreground">{booking.title}</span>
			</p>
			{#if status}
				<span
					class="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium"
					style="border-color: {BOOKING_STATUS_COLORS[status]}"
				>
					<span
						class="size-1.5 rounded-full"
						style="background-color: {BOOKING_STATUS_COLORS[status]}"
					></span>
					{(booking.booking && cancelledByText(booking.booking)) || bookingStatusText(status)}
				</span>
			{:else if booking.label}
				<span
					class="inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[11px] font-medium"
					style="border-color: {LABEL_COLORS[booking.label] ?? 'var(--border)'}"
				>
					<span
						class="size-1.5 rounded-full"
						style="background-color: {LABEL_COLORS[booking.label] ?? 'var(--primary)'}"
					></span>
					{labelText(booking.label)}
				</span>
			{/if}
			{#if booking.booking?.paymentStatus}
				<BookingPaymentStatusBadge status={booking.booking.paymentStatus} class="shrink-0" />
			{/if}
		</div>

		<div class="flex w-44 shrink-0 items-center gap-2">
			<Avatar.Root size="sm">
				<Avatar.Fallback>{member.initial}</Avatar.Fallback>
			</Avatar.Root>
			<span class="truncate text-sm">{member.name}</span>
		</div>
	</button>
{/snippet}

<ViewClassSessionDialog
	bind:open={classSessionDialogOpen}
	classSessionId={selectedClassSessionId}
/>
<ViewBookingDialog
	bind:open={dialogOpen}
	booking={selectedBooking}
	selectedUserRole={selectedBooking ? getUserRole(selectedBooking.userId) : ''}
	selectedUserId={selectedBooking?.userId ?? ''}
/>

{#if bookingsQuery.isPending || classSessionsQuery.isPending}
	<p class="text-sm text-muted-foreground">{m.customers_appointments_loading()}</p>
{:else if bookingsQuery.isError || classSessionsQuery.isError}
	<p class="text-sm text-destructive">{m.customers_appointments_error()}</p>
{:else}
	<div class="overflow-x-auto">
		<div class="min-w-180">
			{#each dayGroups as group (group.key)}
				{#if group.bookings.length === 0}
					<div class="flex items-center gap-4 border-b px-1 py-4 last:border-b-0">
						{@render dateCell(group)}
						<p class="pl-2 text-sm text-muted-foreground">
							{bookings.length === 0
								? m.customers_appointments_none()
								: m.customers_appointments_none_today()}
						</p>
					</div>
				{:else}
					{#each group.bookings as booking, i (booking.id)}
						{@render appointmentRow(group, booking, i === 0)}
					{/each}
				{/if}
			{/each}
		</div>
	</div>
{/if}
