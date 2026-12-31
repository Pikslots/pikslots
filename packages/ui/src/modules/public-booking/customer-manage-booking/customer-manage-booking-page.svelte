<script lang="ts">
	import { onDestroy } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { m } from '$lib/paraglide/messages';
	import { intlLocale } from '$lib/i18n/locale';
	import { Button } from '$lib/components/ui/button/index.js';
	import ConfirmDialog from '$lib/components/ui/confirm-dialog/confirm-dialog.svelte';
	import { LoaderCircle } from '@lucide/svelte';
	import CircleCheck from '@tabler/icons-svelte/icons/circle-check';
	import ClockX from '@tabler/icons-svelte/icons/clock-x';
	import LinkOff from '@tabler/icons-svelte/icons/link-off';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import {
		CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE,
		CUSTOMER_MANAGE_BOOKING_LINK_EXPIRED_MESSAGE,
		type BaseErrorResponse,
		type CustomerManageBookingAction,
		type CustomerManageBookingActionState,
		type CustomerManageBookingResponse
	} from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { getBookingPageDetailsQueryOptions } from '../../api/public-booking-page/get.booking.page.details.by.business.query';
	import {
		customerCancelBookingMutationOptions,
		customerManageBookingQueryOptions,
		customerRequestBookingCodeMutationOptions,
		customerRescheduleBookingMutationOptions
	} from '../../api/public-booking-page/customer.manage.booking';
	import BookingPageWrapper from '../booking-theme-wrapper.svelte';
	import SelectDatetimeStep from '../booking-flow/steps/select-datetime-step.svelte';
	import type { PublicSlot } from '../types';
	import { resetBookingLanguage, useBookingLanguage } from '../utils/booking-locale';
	import CodeDialog from './code-dialog.svelte';

	let { slug, token }: { slug: string; token: string } = $props();

	// The booking page's theme and language, so the page looks like the business.
	const pageQuery = createQuery(() => getBookingPageDetailsQueryOptions(slug));
	const business = $derived(pageQuery.data?.business);
	let bookingLocale = $state<string | null>(null);
	$effect.pre(() => {
		if (business) bookingLocale = useBookingLanguage(business.bookingCustomization.language);
	});
	onDestroy(resetBookingLanguage);

	// A reschedule replaces the link; the page carries on with the new one.
	let currentToken = $state('');
	$effect.pre(() => {
		if (!currentToken) currentToken = token;
	});

	const queryClient = useQueryClient();
	const bookingQuery = createQuery(() => ({
		...customerManageBookingQueryOptions(currentToken),
		enabled: !!currentToken
	}));
	const booking = $derived(bookingQuery.data);

	type Done = { kind: 'cancelled' } | { kind: 'rescheduled'; startTime: string };
	let done = $state<Done | null>(null);
	let picking = $state(false);
	let chosenSlot = $state<PublicSlot | null>(null);
	let linkError = $state<'expired' | 'invalid' | null>(null);
	let pageError = $state('');

	let confirmCancelOpen = $state(false);
	let codeOpen = $state(false);
	let codeAction = $state<CustomerManageBookingAction>('cancel');
	let maskedEmail = $state('');
	let codeError = $state('');

	function linkErrorKind(error: AxiosError<BaseErrorResponse>): 'expired' | 'invalid' {
		return error.response?.data?.message === CUSTOMER_MANAGE_BOOKING_LINK_EXPIRED_MESSAGE
			? 'expired'
			: 'invalid';
	}

	/** Puts an API error where the customer will see it. */
	function showError(error: AxiosError<BaseErrorResponse>): void {
		const status = error.response?.status;
		const message = error.response?.data?.message;
		if (status === 410) {
			codeOpen = false;
			linkError = linkErrorKind(error);
		} else if (status === 400 && message === CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE) {
			codeError = m.manage_booking_code_invalid();
		} else if (status === 429) {
			if (codeOpen) codeError = m.manage_booking_code_too_soon();
			else pageError = m.manage_booking_code_too_soon();
		} else if (status === 409) {
			codeOpen = false;
			chosenSlot = null;
			picking = true;
			pageError = m.manage_booking_time_taken();
		} else {
			codeOpen = false;
			pageError = message || m.manage_booking_failed();
			queryClient.invalidateQueries({ queryKey: ['manage-booking', currentToken] });
		}
	}

	const requestCode = createMutation(() => ({
		...customerRequestBookingCodeMutationOptions(currentToken),
		onSuccess: (result) => {
			maskedEmail = result.maskedEmail;
			codeError = '';
			codeOpen = true;
		},
		onError: showError
	}));

	const cancel = createMutation(() => ({
		...customerCancelBookingMutationOptions(currentToken),
		onSuccess: () => {
			codeOpen = false;
			done = { kind: 'cancelled' };
		},
		onError: showError
	}));

	const reschedule = createMutation(() => ({
		...customerRescheduleBookingMutationOptions(currentToken),
		onSuccess: (result) => {
			codeOpen = false;
			picking = false;
			chosenSlot = null;
			done = { kind: 'rescheduled', startTime: result.bookingStartTime };
			if (result.token) {
				currentToken = result.token;
				// so a refresh opens the new link, not the one that just stopped working
				replaceState(resolve(`/manage-booking?token=${encodeURIComponent(result.token)}`), {});
			}
		},
		onError: showError
	}));

	function askForCode(action: CustomerManageBookingAction) {
		pageError = '';
		codeAction = action;
		requestCode.mutate({ action });
	}

	function submitCode(code: string) {
		codeError = '';
		if (codeAction === 'cancel') cancel.mutate({ code });
		else if (chosenSlot) reschedule.mutate({ code, bookingStartTime: chosenSlot.startTime });
	}

	function startReschedule() {
		pageError = '';
		done = null;
		chosenSlot = null;
		picking = true;
	}

	// ── Display ───────────────────────────────────────────────────────────────

	const hour12 = $derived(business?.bookingCustomization.timeFormat !== '24 hours');

	function formatWhen(iso: string, timeZone: string): string {
		return new Intl.DateTimeFormat(intlLocale(), {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			hour: 'numeric',
			minute: '2-digit',
			hour12,
			timeZone: timeZone || undefined
		}).format(new Date(iso));
	}

	const UNIT: Record<string, 'minute' | 'hour' | 'day' | 'week' | 'month'> = {
		minutes: 'minute',
		hours: 'hour',
		days: 'day',
		weeks: 'week',
		months: 'month'
	};

	function policyText(policy: CustomerManageBookingResponse['cancellationPolicy']): string {
		if (!policy || policy.value <= 0) return m.manage_booking_policy_none();
		const time = new Intl.NumberFormat(intlLocale(), {
			style: 'unit',
			unit: UNIT[policy.unit],
			unitDisplay: 'long'
		}).format(policy.value);
		return m.manage_booking_policy({ time });
	}

	function blockedText(state: CustomerManageBookingActionState, businessName: string): string {
		switch (state.blockedReason) {
			case 'cancelled':
				return m.manage_booking_blocked_cancelled({ business: businessName });
			case 'started':
				return m.manage_booking_blocked_started();
			case 'too_late':
				return m.manage_booking_blocked_too_late({ business: businessName });
			case 'no_email':
				return m.manage_booking_blocked_no_email({ business: businessName });
			default:
				return m.manage_booking_blocked_disabled({ business: businessName });
		}
	}

	/**
	 * Why something isn't offered. An action the business simply doesn't offer
	 * goes unmentioned while the other is available.
	 */
	const blockedNote = $derived.by(() => {
		if (!booking) return '';
		const states = [booking.cancel, booking.reschedule];
		const blocked =
			states.find((state) => !state.allowed && state.blockedReason !== 'disabled') ??
			(states.every((state) => !state.allowed) ? states[0] : null);
		return blocked ? blockedText(blocked, booking.businessName) : '';
	});

	/** The service's buffer, which the slot list needs; the booking page lists it. */
	const bufferTimeInMins = $derived.by(() => {
		const services = pageQuery.data?.services;
		if (!services || !booking) return 0;
		const all = [...services.services, ...services.groups.flatMap((group) => group.services)];
		return all.find((service) => service.id === booking.serviceId)?.bufferTimeInMins ?? 0;
	});

	type View = 'loading' | 'details' | 'pick' | 'done' | 'expired' | 'invalid';
	const view = $derived<View>(
		!token
			? 'invalid'
			: done
				? 'done'
				: linkError
					? linkError
					: bookingQuery.isError
						? linkErrorKind(bookingQuery.error)
						: booking
							? picking
								? 'pick'
								: 'details'
							: 'loading'
	);

	const anyPending = $derived(requestCode.isPending || cancel.isPending || reschedule.isPending);
</script>

{#snippet detailRow(label: string, value: string)}
	{#if value}
		<div class="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
			<dt class="w-32 shrink-0 text-sm text-muted-foreground">{label}</dt>
			<dd class="text-sm font-medium">{value}</dd>
		</div>
	{/if}
{/snippet}

{#snippet message(icon: typeof CircleCheck, title: string, description: string)}
	{@const Icon = icon}
	<div class="flex flex-col items-center gap-3 border bg-card p-8 text-center shadow-sm">
		<Icon size={40} class="text-primary" />
		<h1 class="text-xl font-bold">{title}</h1>
		<p class="text-sm text-muted-foreground">{description}</p>
		<Button href={resolve('/')} variant="outline" class="mt-2">{m.manage_booking_back()}</Button>
	</div>
{/snippet}

{#snippet content()}
	<div class="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-4 py-10">
		{#if pageError && (view === 'details' || view === 'pick')}
			<p
				class="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
				role="alert"
			>
				{pageError}
			</p>
		{/if}

		{#if view === 'loading'}
			<div class="flex justify-center">
				<LoaderCircle class="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		{:else if view === 'details' && booking}
			<div class="flex flex-col gap-6 border bg-card p-6 shadow-sm">
				<div class="flex flex-col gap-1">
					<span class="text-sm text-muted-foreground">{booking.businessName}</span>
					<h1 class="text-2xl font-bold">
						{booking.status === 'cancelled'
							? m.manage_booking_title_cancelled()
							: m.manage_booking_title()}
					</h1>
					{#if booking.customerName}
						<p class="text-sm text-muted-foreground">
							{booking.customerName}{booking.maskedEmail ? ` · ${booking.maskedEmail}` : ''}
						</p>
					{/if}
				</div>

				<dl class="flex flex-col gap-3">
					{@render detailRow(
						m.manage_booking_when(),
						formatWhen(booking.bookingStartTime, booking.timeZone)
					)}
					{@render detailRow(m.manage_booking_service(), booking.serviceTitle)}
					{@render detailRow(m.manage_booking_with(), booking.teamMemberName)}
					{@render detailRow(m.manage_booking_ref(), booking.bookingRef)}
				</dl>

				{#if booking.status !== 'cancelled'}
					<p class="text-sm text-muted-foreground">{policyText(booking.cancellationPolicy)}</p>
				{/if}

				<div class="flex flex-col gap-2 sm:flex-row">
					{#if booking.reschedule.allowed}
						<Button disabled={anyPending} onclick={startReschedule}>
							{m.manage_booking_reschedule()}
						</Button>
					{/if}
					{#if booking.cancel.allowed}
						<Button
							variant="outline"
							disabled={anyPending}
							onclick={() => (confirmCancelOpen = true)}
						>
							{m.manage_booking_cancel()}
						</Button>
					{/if}
					<Button href={resolve('/')} variant="ghost">{m.manage_booking_book_again()}</Button>
				</div>

				{#if blockedNote}
					<p class="text-sm text-muted-foreground">{blockedNote}</p>
				{/if}
			</div>
		{:else if view === 'pick' && booking && business}
			<div class="flex flex-col gap-4">
				<div class="flex items-center justify-between gap-2">
					<h1 class="text-xl font-bold">{m.manage_booking_pick_time_title()}</h1>
					<Button
						variant="ghost"
						disabled={anyPending}
						onclick={() => {
							picking = false;
							chosenSlot = null;
							pageError = '';
						}}
					>
						{m.manage_booking_pick_time_back()}
					</Button>
				</div>
				<p class="text-sm text-muted-foreground">
					{m.manage_booking_current_time({
						when: formatWhen(booking.bookingStartTime, booking.timeZone)
					})}
				</p>

				{#if booking.userId}
					<SelectDatetimeStep
						durationInMins={booking.durationInMins}
						{bufferTimeInMins}
						businessHours={business.businessHours}
						timeZone={booking.timeZone}
						serviceId={booking.serviceId}
						userId={booking.userId}
						{business}
						onSelect={(_date, slot) => {
							chosenSlot = slot;
							pageError = '';
						}}
					/>
				{/if}

				{#if chosenSlot}
					<div
						class="flex flex-col gap-3 border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
					>
						<p class="text-sm">
							{m.manage_booking_confirm_move({
								when: formatWhen(chosenSlot.startTime, booking.timeZone)
							})}
						</p>
						<Button disabled={anyPending} onclick={() => askForCode('reschedule')}>
							{requestCode.isPending ? m.common_loading() : m.manage_booking_confirm_move_action()}
						</Button>
					</div>
				{/if}
			</div>
		{:else if view === 'done' && done}
			{#if done.kind === 'cancelled'}
				{@render message(
					CircleCheck,
					m.manage_booking_cancelled_title(),
					m.manage_booking_cancelled_description()
				)}
			{:else}
				{@render message(
					CircleCheck,
					m.manage_booking_rescheduled_title(),
					m.manage_booking_rescheduled_description({
						when: formatWhen(done.startTime, booking?.timeZone ?? '')
					})
				)}
			{/if}
		{:else if view === 'expired'}
			{@render message(
				ClockX,
				m.manage_booking_expired_title(),
				m.manage_booking_expired_description()
			)}
		{:else}
			{@render message(
				LinkOff,
				m.manage_booking_invalid_title(),
				m.manage_booking_invalid_description()
			)}
		{/if}
	</div>

	<ConfirmDialog
		bind:open={confirmCancelOpen}
		title={m.manage_booking_cancel_confirm_title()}
		description={m.manage_booking_cancel_confirm_description()}
		confirmLabel={m.manage_booking_cancel_confirm_yes()}
		cancelLabel={m.manage_booking_cancel_confirm_no()}
		loadingLabel={m.common_loading()}
		loading={requestCode.isPending}
		onConfirm={() => {
			confirmCancelOpen = false;
			askForCode('cancel');
		}}
	/>

	<CodeDialog
		bind:open={codeOpen}
		{maskedEmail}
		confirmLabel={codeAction === 'cancel'
			? m.manage_booking_cancel_confirm_yes()
			: m.manage_booking_code_submit()}
		pending={cancel.isPending || reschedule.isPending}
		resending={requestCode.isPending}
		error={codeError}
		onSubmit={submitCode}
		onResend={() => requestCode.mutate({ action: codeAction })}
	/>
{/snippet}

{#if business && bookingLocale}
	{#key bookingLocale}
		<BookingPageWrapper {business}>
			{@render content()}
		</BookingPageWrapper>
	{/key}
{:else if pageQuery.isError}
	{@render content()}
{:else}
	<div class="flex min-h-screen items-center justify-center">
		<LoaderCircle class="h-8 w-8 animate-spin text-muted-foreground" />
	</div>
{/if}
