<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import * as Table from '$lib/components/ui/table/index.js';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import ChevronRight from '@tabler/icons-svelte/icons/chevron-right';
	import { createInfiniteQuery } from '@tanstack/svelte-query';
	import { workingHourToUTC } from '@pikslots/datetime';
	import type { PaymentStatus } from '@pikslots/shared';
	import { SvelteSet } from 'svelte/reactivity';
	import {
		businessPaymentsQueryOptions,
		type BusinessPaymentsFilter
	} from '../../api/payment-transactions/business.payment.transactions';
	import {
		PAYMENT_STATUSES,
		formatMoney,
		formatPaymentDate,
		paymentKindLabel,
		paymentMethodText,
		paymentStatusLabel,
		refundStatusLabel
	} from '../payment-format';
	import PaymentStatusBadge from './payment-status-badge.svelte';

	let { businessId, timeZone }: { businessId: string; timeZone: string } = $props();

	type StatusFilter = 'all' | PaymentStatus;
	let status = $state<StatusFilter>('all');
	// 'YYYY-MM-DD' in the business's timezone; empty means no bound
	let fromDate = $state('');
	let toDate = $state('');

	const rangeInvalid = $derived(!!fromDate && !!toDate && fromDate > toDate);

	const filter = $derived<BusinessPaymentsFilter>({
		status: status === 'all' ? undefined : status,
		from: fromDate && !rangeInvalid ? workingHourToUTC(fromDate, '00:00', timeZone) : undefined,
		to: toDate && !rangeInvalid ? workingHourToUTC(toDate, '23:59:59.999', timeZone) : undefined
	});

	const paymentsQuery = createInfiniteQuery(() => ({
		...businessPaymentsQueryOptions(businessId, filter),
		enabled: !!businessId
	}));
	const payments = $derived(paymentsQuery.data?.pages.flatMap((page) => page.transactions) ?? []);
	const filtered = $derived(status !== 'all' || !!fromDate || !!toDate);

	const expanded = new SvelteSet<string>();
	function toggle(id: string) {
		if (expanded.has(id)) expanded.delete(id);
		else expanded.add(id);
	}

	const statusOptions = $derived<{ value: StatusFilter; label: string }[]>([
		{ value: 'all', label: m.payments_filter_all() },
		...PAYMENT_STATUSES.map((value) => ({ value, label: paymentStatusLabel[value]() }))
	]);

	function clearFilters() {
		status = 'all';
		fromDate = '';
		toDate = '';
	}

	const dateInputClass =
		'h-9 rounded-md border border-input bg-background px-3 text-xs shadow-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none';
</script>

<div class="flex flex-col gap-4">
	<!-- Filters -->
	<div class="flex flex-wrap items-end gap-3">
		<div class="flex flex-col gap-1">
			<span class="text-xs text-muted-foreground" id="payments-status-label">
				{m.payments_col_status()}
			</span>
			<Select.Root type="single" bind:value={status}>
				<Select.Trigger class="w-48 text-xs" aria-labelledby="payments-status-label">
					{statusOptions.find((o) => o.value === status)?.label}
				</Select.Trigger>
				<Select.Content>
					{#each statusOptions as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</div>
		<label class="flex flex-col gap-1">
			<span class="text-xs text-muted-foreground">{m.payments_filter_from()}</span>
			<input type="date" bind:value={fromDate} class={dateInputClass} />
		</label>
		<label class="flex flex-col gap-1">
			<span class="text-xs text-muted-foreground">{m.payments_filter_to()}</span>
			<input type="date" bind:value={toDate} class={dateInputClass} />
		</label>
		{#if filtered}
			<Button variant="ghost" size="sm" onclick={clearFilters}>{m.payments_filter_clear()}</Button>
		{/if}
	</div>
	{#if rangeInvalid}
		<span class="text-xs text-destructive" role="alert">{m.payments_filter_range_invalid()}</span>
	{/if}

	{#if paymentsQuery.isPending}
		<div class="flex flex-col gap-2">
			{#each [1, 2, 3, 4] as row (row)}
				<Skeleton class="h-10 w-full" />
			{/each}
		</div>
	{:else if paymentsQuery.isError}
		<div class="flex flex-col items-center gap-2 py-16 text-center">
			<span class="text-xs text-muted-foreground">{m.payments_load_failed()}</span>
			<Button variant="outline" size="sm" onclick={() => paymentsQuery.refetch()}>
				{m.payments_retry()}
			</Button>
		</div>
	{:else if payments.length === 0}
		<div class="flex flex-col items-center justify-center gap-1 py-24 text-center">
			<span class="text-xs font-semibold">{m.payments_history_empty_title()}</span>
			<span class="text-xs text-muted-foreground">
				{filtered ? m.payments_history_empty_description() : m.payments_history_empty_none()}
			</span>
		</div>
	{:else}
		<div class="overflow-x-auto border">
			<Table.Root class="text-xs">
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-8"><span class="sr-only">{m.payments_refunds()}</span></Table.Head>
						<Table.Head>{m.payments_col_date()}</Table.Head>
						<Table.Head>{m.payments_col_booking()}</Table.Head>
						<Table.Head class="text-right">{m.payments_col_amount()}</Table.Head>
						<Table.Head>{m.payments_col_kind()}</Table.Head>
						<Table.Head>{m.payments_col_status()}</Table.Head>
						<Table.Head>{m.payments_col_method()}</Table.Head>
						<Table.Head class="text-right">{m.payments_col_commission()}</Table.Head>
						<Table.Head class="text-right">{m.payments_col_refunded()}</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each payments as payment (payment.id)}
						{@const open = expanded.has(payment.id)}
						<Table.Row class="cursor-pointer" onclick={() => toggle(payment.id)}>
							<Table.Cell>
								<button
									type="button"
									class="flex items-center text-muted-foreground"
									aria-expanded={open}
									aria-label={m.payments_show_details({ ref: payment.bookingRef })}
									onclick={(event) => {
										event.stopPropagation();
										toggle(payment.id);
									}}
								>
									{#if open}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}
								</button>
							</Table.Cell>
							<Table.Cell class="whitespace-nowrap">
								{formatPaymentDate(payment.createdAt, timeZone)}
							</Table.Cell>
							<Table.Cell class="font-mono">
								{payment.bookingRef}
								{#if payment.testMode}
									<Badge variant="outline" class="ml-1 text-[10px]">{m.payments_test_badge()}</Badge
									>
								{/if}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{formatMoney(payment.amount, payment.currency)}
							</Table.Cell>
							<Table.Cell>{paymentKindLabel[payment.kind]()}</Table.Cell>
							<Table.Cell><PaymentStatusBadge status={payment.status} /></Table.Cell>
							<Table.Cell class="max-w-40 truncate">{paymentMethodText(payment)}</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{payment.commission ? formatMoney(payment.commission, payment.currency) : '—'}
							</Table.Cell>
							<Table.Cell class="text-right tabular-nums">
								{Number(payment.refundedAmount) > 0
									? formatMoney(payment.refundedAmount, payment.currency)
									: '—'}
							</Table.Cell>
						</Table.Row>
						{#if open}
							<Table.Row class="bg-muted/30 hover:bg-muted/30">
								<Table.Cell></Table.Cell>
								<Table.Cell colspan={8} class="py-3">
									<div class="flex flex-col gap-2">
										<span class="text-muted-foreground">
											{m.payments_provider_id()}:
											<span class="font-mono text-foreground"
												>{payment.providerPaymentId ?? '—'}</span
											>
										</span>
										{#if payment.cancellationReason}
											<span class="text-muted-foreground">
												{m.payments_cancellation_reason()}: {payment.cancellationReason}
											</span>
										{/if}
										<span class="font-medium">{m.payments_refunds()}</span>
										{#if payment.refunds.length === 0}
											<span class="text-muted-foreground">{m.payments_no_refunds()}</span>
										{:else}
											<ul class="flex flex-col gap-1">
												{#each payment.refunds as refund (refund.id)}
													<li class="flex flex-wrap gap-x-4 gap-y-0.5">
														<span class="whitespace-nowrap">
															{formatPaymentDate(refund.createdAt, timeZone)}
														</span>
														<span class="tabular-nums">
															{formatMoney(refund.amount, refund.currency)}
														</span>
														<span class="text-muted-foreground">
															{refundStatusLabel[refund.status]()}
														</span>
														<span class="text-muted-foreground">{refund.reason}</span>
													</li>
												{/each}
											</ul>
										{/if}
									</div>
								</Table.Cell>
							</Table.Row>
						{/if}
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		{#if paymentsQuery.hasNextPage}
			<Button
				variant="outline"
				size="sm"
				class="self-center"
				disabled={paymentsQuery.isFetchingNextPage}
				onclick={() => paymentsQuery.fetchNextPage()}
			>
				{paymentsQuery.isFetchingNextPage ? m.common_loading() : m.payments_load_more()}
			</Button>
		{/if}
	{/if}
</div>
