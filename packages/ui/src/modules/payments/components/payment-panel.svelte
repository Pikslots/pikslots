<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import { ConfirmDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import type { PaymentTransactionResponse } from '@pikslots/shared';
	import {
		bookingPaymentQueryOptions,
		businessPaymentsKey,
		cancelPaymentMutationOptions,
		capturePaymentMutationOptions,
		classSeatPaymentQueryOptions,
		refundPaymentMutationOptions,
		targetPaymentKey
	} from '../../api/payment-transactions/business.payment.transactions';
	import {
		formatMoney,
		formatPaymentDate,
		paymentKindLabel,
		paymentMethodText,
		refundStatusLabel
	} from '../payment-format';
	import BookingPaymentStatusBadge from './booking-payment-status-badge.svelte';
	import PaymentStatusBadge from './payment-status-badge.svelte';
	import RefundDialog from './refund-dialog.svelte';
	import { authStore } from '$stores/auth.svelte';

	let {
		businessId,
		timeZone,
		target
	}: {
		businessId: string;
		timeZone: string;
		/** A service booking (its uuid), or a guest's seat in a class session. */
		target:
			| { kind: 'booking'; bookingId: string }
			| { kind: 'class_seat'; classSessionId: string; customerId: string };
	} = $props();

	// Payments are for the Business Owner and Admins; the API refuses everyone else
	const role = $derived(authStore.getPayloadData()?.role);
	const canSeePayments = $derived(
		role === 'Platform Owner' || role === 'Business Owner' || role === 'Admin'
	);

	const queryClient = useQueryClient();
	const paymentOptions = $derived(
		target.kind === 'booking'
			? bookingPaymentQueryOptions(businessId, target.bookingId)
			: classSeatPaymentQueryOptions(businessId, target.classSessionId, target.customerId)
	);
	const paymentQuery = createQuery(() => ({
		...paymentOptions,
		enabled: paymentOptions.enabled !== false && canSeePayments
	}));
	const payment = $derived(paymentQuery.data ?? null);

	function refresh(updated: PaymentTransactionResponse) {
		queryClient.setQueryData(paymentOptions.queryKey, updated);
		void queryClient.invalidateQueries({ queryKey: targetPaymentKey(businessId) });
		void queryClient.invalidateQueries({ queryKey: businessPaymentsKey(businessId) });
		void queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-user'] });
		void queryClient.invalidateQueries({ queryKey: ['bookings-by-business-for-customer'] });
	}

	let confirmCancelOpen = $state(false);
	let refundOpen = $state(false);

	const captureMutation = createMutation(() => ({
		...capturePaymentMutationOptions(),
		onSuccess: (updated) => {
			toast.success(m.payments_captured());
			refresh(updated);
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_action_failed())
	}));

	const cancelMutation = createMutation(() => ({
		...cancelPaymentMutationOptions(),
		onSuccess: (updated) => {
			toast.success(m.payments_canceled_toast());
			confirmCancelOpen = false;
			refresh(updated);
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_action_failed())
	}));

	const refundMutation = createMutation(() => ({
		...refundPaymentMutationOptions(),
		onSuccess: (updated) => {
			toast.success(m.payments_refunded_toast());
			refundOpen = false;
			refresh(updated);
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.payments_action_failed())
	}));

	const busy = $derived(
		captureMutation.isPending || cancelMutation.isPending || refundMutation.isPending
	);
	const canRefund = $derived(
		!!payment && payment.status === 'succeeded' && Number(payment.refundableAmount) > 0
	);
</script>

{#if !canSeePayments}
	<!-- nothing to show -->
{:else if paymentQuery.isPending}
	<Skeleton class="h-20 w-full" />
{:else if paymentQuery.isError}
	<div class="flex items-center justify-between gap-2 border px-3 py-2.5">
		<span class="text-xs text-muted-foreground">{m.payments_load_failed()}</span>
		<Button size="sm" variant="outline" onclick={() => paymentQuery.refetch()}>
			{m.payments_retry()}
		</Button>
	</div>
{:else if payment}
	<section class="flex flex-col gap-3 border px-3 py-3" aria-label={m.payments_panel_title()}>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-xs font-semibold">{m.payments_panel_title()}</span>
			<div class="flex flex-wrap items-center gap-1.5">
				<BookingPaymentStatusBadge status={payment.bookingPaymentStatus} />
				{#if payment.testMode}
					<Badge variant="outline" class="text-[11px]">{m.payments_test_badge()}</Badge>
				{/if}
			</div>
		</div>

		<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
			<dt class="text-muted-foreground">{m.payments_col_amount()}</dt>
			<dd class="tabular-nums">
				{formatMoney(payment.amount, payment.currency)}
				<span class="text-muted-foreground">· {paymentKindLabel[payment.kind]()}</span>
			</dd>
			<dt class="text-muted-foreground">{m.payments_col_status()}</dt>
			<dd><PaymentStatusBadge status={payment.status} /></dd>
			<dt class="text-muted-foreground">{m.payments_col_method()}</dt>
			<dd>{paymentMethodText(payment)}</dd>
			<dt class="text-muted-foreground">{m.payments_col_commission()}</dt>
			<dd class="tabular-nums">
				{payment.commission ? formatMoney(payment.commission, payment.currency) : '—'}
			</dd>
			{#if Number(payment.refundedAmount) > 0}
				<dt class="text-muted-foreground">{m.payments_col_refunded()}</dt>
				<dd class="tabular-nums">{formatMoney(payment.refundedAmount, payment.currency)}</dd>
			{/if}
			{#if payment.paidAt}
				<dt class="text-muted-foreground">{m.payments_paid_at()}</dt>
				<dd>{formatPaymentDate(payment.paidAt, timeZone)}</dd>
			{/if}
			{#if payment.cancellationReason}
				<dt class="text-muted-foreground">{m.payments_cancellation_reason()}</dt>
				<dd>{payment.cancellationReason}</dd>
			{/if}
			<dt class="text-muted-foreground">{m.payments_provider_id()}</dt>
			<dd class="truncate font-mono text-[11px]">{payment.providerPaymentId ?? '—'}</dd>
		</dl>

		{#if payment.status === 'waiting_for_capture'}
			<div class="flex flex-col gap-2 border-t pt-3">
				<p class="text-xs text-muted-foreground">
					{payment.captureExpiresAt
						? m.payments_capture_deadline({
								date: formatPaymentDate(payment.captureExpiresAt, timeZone)
							})
						: m.payments_capture_hint()}
				</p>
				<div class="flex gap-2">
					<Button size="sm" disabled={busy} onclick={() => captureMutation.mutate(payment.id)}>
						{captureMutation.isPending ? m.payments_capturing() : m.payments_capture()}
					</Button>
					<Button
						size="sm"
						variant="outline"
						disabled={busy}
						onclick={() => (confirmCancelOpen = true)}
					>
						{m.payments_cancel_payment()}
					</Button>
				</div>
			</div>
		{/if}

		{#if canRefund}
			<div class="flex border-t pt-3">
				<Button size="sm" variant="outline" disabled={busy} onclick={() => (refundOpen = true)}>
					{m.payments_refund()}
				</Button>
			</div>
		{/if}

		{#if payment.refunds.length > 0}
			<div class="flex flex-col gap-1 border-t pt-3">
				<span class="text-xs font-medium">{m.payments_refunds()}</span>
				<ul class="flex flex-col gap-1">
					{#each payment.refunds as refund (refund.id)}
						<li class="flex flex-wrap items-center justify-between gap-2 text-xs">
							<span class="tabular-nums">{formatMoney(refund.amount, refund.currency)}</span>
							<span class="text-muted-foreground">{refundStatusLabel[refund.status]()}</span>
							<span class="text-muted-foreground"
								>{formatPaymentDate(refund.createdAt, timeZone)}</span
							>
							<span class="w-full truncate text-muted-foreground">{refund.reason}</span>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>

	<ConfirmDialog
		bind:open={confirmCancelOpen}
		title={m.payments_cancel_title()}
		description={m.payments_cancel_description({
			amount: formatMoney(payment.amount, payment.currency)
		})}
		confirmLabel={m.payments_cancel_payment()}
		cancelLabel={m.payments_keep()}
		loadingLabel={m.payments_canceling()}
		loading={cancelMutation.isPending}
		onConfirm={() => cancelMutation.mutate(payment.id)}
	/>
	<RefundDialog
		bind:open={refundOpen}
		{payment}
		saving={refundMutation.isPending}
		onRefund={(input) => refundMutation.mutate({ transactionId: payment.id, ...input })}
	/>
{:else}
	<p class="text-xs text-muted-foreground">{m.payments_none()}</p>
{/if}
