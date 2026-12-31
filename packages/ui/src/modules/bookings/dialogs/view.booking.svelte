<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Tabs from '$lib/components/ui/tabs/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { ConfirmDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import axios from 'axios';
	import { deleteBookingMutationOptions } from '../../api/booking/delete.booking.mutation';
	import {
		CalendarDays,
		ClipboardList,
		Clock,
		History,
		Info,
		LoaderCircle,
		MessageSquare,
		Pencil,
		Trash2,
		UserRound,
		UsersRound,
		Wallet
	} from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { formatInTimeZone } from '$lib/i18n/locale';
	import { businessStore } from '$stores/business.svelte';
	import { formatCost, formatDuration } from '$utils/format-time-duration';
	import { BOOKING_STATUS_COLORS, bookingStatusText } from '../components/statuses';
	import EditBookingDialog from './edit.booking.svelte';
	import CustomFieldAnswers from '../components/custom-field-answers.svelte';
	import type { BookingPaymentStatus, BookingStatus, CustomFieldAnswer } from '@pikslots/shared';
	import PaymentPanel from '../../payments/components/payment-panel.svelte';
	import BookingPaymentStatusBadge from '../../payments/components/booking-payment-status-badge.svelte';

	export type BookingEvent = {
		id: string;
		title: string;
		start: Date;
		end: Date;
		durationMins: number;
		host: string;
		guests: { name: string; deleted?: boolean }[];
		bookingId: string;
		source: string;
		color?: string;
		status: BookingStatus;
		cancelledBy?: string; // "Cancelled by ...", when the booking is cancelled and who did it was recorded
		cancelledAt?: Date;
		notes?: string;
		/** The customer's answers to the custom fields, when booked online. */
		customFieldAnswers?: CustomFieldAnswer[];
		/** Where the booking's online payment stands; null or missing when it has none. */
		paymentStatus?: BookingPaymentStatus | null;
		serviceId: string;
		customerId: string;
		userId: string;
		serviceSnapshot: {
			title: string;
			durationInMins: number;
			cost: number;
			colorCode: string;
		};
	};

	let {
		open = $bindable(false),
		booking,
		selectedUserRole,
		selectedUserId
	}: {
		open: boolean;
		booking: BookingEvent | null;
		selectedUserRole: string;
		selectedUserId: string;
	} = $props();

	let editDialogOpen = $state(false);
	let confirmDeleteOpen = $state(false);

	const businessTimezone = $derived(
		businessStore.selectedBusiness?.locationDetails?.timeZone || 'UTC'
	);
	const currency = $derived(businessStore.selectedBusiness?.locationDetails?.currency ?? '');

	const queryClient = useQueryClient();
	const deleteMutation = createMutation(deleteBookingMutationOptions);

	$effect(() => {
		if (deleteMutation.isSuccess) {
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-user'] });
			queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-customer'] });
			toast.success(m.bookings_deleted());
			confirmDeleteOpen = false;
			open = false;
			deleteMutation.reset();
		}

		if (deleteMutation.isError) {
			const error = deleteMutation.error;
			if (axios.isAxiosError(error)) {
				toast.error(error?.response?.data?.message ?? m.bookings_delete_failed());
			} else {
				toast.error(m.bookings_delete_failed());
			}
			deleteMutation.reset();
		}
	});

	// Names the booking, and warns when the customer will get a cancellation email
	const deleteDescription = $derived.by(() => {
		if (!booking) return '';
		const description = m.bookings_delete_description({
			service: booking.serviceSnapshot.title,
			date: formatDate(booking.start),
			time: formatTime(booking.start),
			customer: booking.guests.length
				? booking.guests.map((guest) => guest.name).join(', ')
				: m.bookings_no_customer()
		});
		// No email goes out about a booking that has already started
		const emailsCustomer =
			booking.guests.length > 0 &&
			booking.start.getTime() > Date.now() &&
			businessStore.selectedBusiness?.customerNotifications?.notifyBookingCancellations;
		return emailsCustomer ? `${description} ${m.bookings_delete_email_notice()}` : description;
	});

	function onDelete() {
		if (!booking) return;
		deleteMutation.mutate(booking.id);
	}

	function formatDate(date: Date) {
		return formatInTimeZone(
			date.toISOString(),
			businessTimezone,
			{ weekday: 'short', day: 'numeric', month: 'short' },
			'en-GB'
		);
	}

	function formatTime(date: Date) {
		return formatInTimeZone(date.toISOString(), businessTimezone, {
			hour: 'numeric',
			minute: '2-digit'
		});
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
		{#if booking}
			<!-- Header: the service's color, what and when -->
			<div
				class="h-1.5 shrink-0"
				style="background-color: {booking.color ?? 'var(--primary)'}"
			></div>
			<Dialog.Header class="gap-2 border-b px-5 pt-4 pr-12 pb-4">
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-xs font-medium text-muted-foreground">{m.bookings_appointment()}</span>
					{#if booking.paymentStatus}
						<BookingPaymentStatusBadge status={booking.paymentStatus} />
					{/if}
					<span
						class="inline-flex items-center gap-1.5 border px-1.5 py-0.5 text-[11px] font-medium"
						style="border-color: {BOOKING_STATUS_COLORS[booking.status]}"
					>
						<span
							class="size-1.5 rounded-full"
							style="background-color: {BOOKING_STATUS_COLORS[booking.status]}"
						></span>
						<span class="max-w-28 truncate">{bookingStatusText(booking.status)}</span>
					</span>
				</div>
				<Dialog.Title class="text-lg leading-tight font-semibold">{booking.title}</Dialog.Title>
				<Dialog.Description class="flex items-center gap-1.5 text-sm text-muted-foreground">
					<CalendarDays class="size-3.5 shrink-0" />
					{formatDate(booking.start)} · {formatTime(booking.start)} – {formatTime(booking.end)}
				</Dialog.Description>
				{#if booking.cancelledBy}
					<p class="text-xs text-muted-foreground">
						{booking.cancelledBy}{booking.cancelledAt
							? ` · ${formatDate(booking.cancelledAt)}, ${formatTime(booking.cancelledAt)}`
							: ''}
					</p>
				{/if}
			</Dialog.Header>

			<Tabs.Root value="details" class="flex min-h-0 flex-1 flex-col gap-0">
				<Tabs.List variant="line" class="justify-start px-5 pt-2">
					<Tabs.Trigger value="details" class="cursor-pointer"
						>{m.bookings_tab_details()}</Tabs.Trigger
					>
					<Tabs.Trigger value="history" class="cursor-pointer"
						>{m.bookings_tab_history()}</Tabs.Trigger
					>
				</Tabs.List>

				<Tabs.Content value="details" class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
					<div class="grid grid-cols-2 gap-3">
						<div class="border bg-muted/30 px-3 py-2.5">
							<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
								<Clock class="size-3.5" />
								{m.bookings_duration()}
							</p>
							<p class="mt-1 text-sm font-semibold tabular-nums">
								{formatDuration(booking.durationMins)}
							</p>
						</div>
						<div class="border bg-muted/30 px-3 py-2.5">
							<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
								<Wallet class="size-3.5" />
								{m.bookings_price()}
							</p>
							<p class="mt-1 text-sm font-semibold tabular-nums">
								{formatCost(booking.serviceSnapshot.cost / 100, currency)}
							</p>
						</div>
					</div>

					{#if booking.paymentStatus && businessStore.selectedBusiness}
						<div class="mt-4">
							<PaymentPanel
								businessId={businessStore.selectedBusiness.id}
								timeZone={businessTimezone}
								target={{ kind: 'booking', bookingId: booking.id }}
							/>
						</div>
					{/if}

					<dl class="mt-4 divide-y">
						<div class="flex items-start gap-3 py-3">
							<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<UsersRound class="size-3.5" />
								{booking.guests.length === 1 ? m.bookings_customer() : m.bookings_customers()}
							</dt>
							<dd class="flex min-w-0 flex-col gap-1.5">
								{#each booking.guests as guest, i (i)}
									<span class="flex items-center gap-2">
										<span
											class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
										>
											{guest.name[0]?.toUpperCase()}
										</span>
										<span class="truncate text-sm">{guest.name}</span>
										{#if guest.deleted}
											<Badge variant="secondary" class="h-5 px-1.5 text-[10px]"
												>{m.bookings_customer_deleted()}</Badge
											>
										{/if}
									</span>
								{:else}
									<span class="text-sm text-muted-foreground">{m.bookings_no_customer()}</span>
								{/each}
							</dd>
						</div>
						<div class="flex items-center gap-3 py-3">
							<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<UserRound class="size-3.5" />
								{m.bookings_with()}
							</dt>
							<dd class="flex min-w-0 items-center gap-2">
								<Avatar.Root class="size-6 text-[10px]">
									<Avatar.Fallback class="bg-primary text-[10px] text-primary-foreground">
										{booking.host[0]}
									</Avatar.Fallback>
								</Avatar.Root>
								<span class="truncate text-sm">{booking.host}</span>
							</dd>
						</div>
						<div class="flex items-start gap-3 py-3">
							<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<Info class="size-3.5" />
								{m.bookings_booked_via()}
							</dt>
							<dd class="min-w-0">
								<p class="text-sm">{booking.source}</p>
								<p class="truncate text-xs text-muted-foreground">
									{m.bookings_id({ id: booking.bookingId })}
								</p>
							</dd>
						</div>
						{#if booking.notes}
							<div class="flex items-start gap-3 py-3">
								<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
									<MessageSquare class="size-3.5" />
									{m.bookings_notes()}
								</dt>
								<dd class="min-w-0 text-sm whitespace-pre-line">{booking.notes}</dd>
							</div>
						{/if}
						{#if booking.customFieldAnswers?.length}
							<div class="flex items-start gap-3 py-3">
								<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
									<ClipboardList class="size-3.5" />
									{m.bookings_form_answers()}
								</dt>
								<dd class="min-w-0 flex-1">
									<CustomFieldAnswers answers={booking.customFieldAnswers} />
								</dd>
							</div>
						{/if}
					</dl>
				</Tabs.Content>

				<Tabs.Content value="history" class="min-h-0 flex-1 overflow-y-auto px-5">
					<div class="flex flex-col items-center justify-center gap-2 py-12 text-center">
						<History class="size-6 text-muted-foreground" />
						<p class="text-sm text-muted-foreground">{m.bookings_no_history()}</p>
					</div>
				</Tabs.Content>
			</Tabs.Root>

			<!-- Footer -->
			<div class="flex items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3">
				<Button
					variant="ghost"
					class="text-destructive hover:bg-destructive/10 hover:text-destructive"
					onclick={() => (confirmDeleteOpen = true)}
					disabled={deleteMutation.isPending}
				>
					{#if deleteMutation.isPending}
						<LoaderCircle class="animate-spin" /> {m.common_deleting()}
					{:else}
						<Trash2 /> {m.common_delete()}
					{/if}
				</Button>
				<Button
					onclick={() => {
						open = false;
						editDialogOpen = true;
					}}
				>
					<Pencil />
					{m.common_edit()}
				</Button>
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<ConfirmDialog
	bind:open={confirmDeleteOpen}
	title={m.bookings_delete_title()}
	description={deleteDescription}
	loading={deleteMutation.isPending}
	onConfirm={onDelete}
/>

<EditBookingDialog bind:open={editDialogOpen} {booking} {selectedUserRole} {selectedUserId} />
