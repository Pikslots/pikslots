<!-- Settings → Payments → Booking Page payments: how customers pay on the Booking Page. -->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import AlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import {
		PAYMENT_SETTINGS_INPUT_LIMITS,
		type CaptureMode,
		type DepositType,
		type PaymentAmountMode,
		type PaymentRequirement,
		type PaymentSettingsInput,
		type PaymentSettingsResponse
	} from '@pikslots/shared';
	import { businessStore } from '../../core/store/business.svelte';
	import {
		paymentSettingsKey,
		paymentSettingsQueryOptions,
		updatePaymentSettingsMutationOptions
	} from '../../api/payment-settings/business.payment.settings';
	import { paymentProviderSetupQueryOptions } from '../../api/payment-providers/business.payment.providers';

	const business = $derived(businessStore.selectedBusiness);
	const businessId = $derived(business?.id ?? '');

	const queryClient = useQueryClient();
	// Both load in parallel: the rules, and whether YooKassa is connected
	const settingsQuery = createQuery(() => paymentSettingsQueryOptions(businessId));
	const providerQuery = createQuery(() => paymentProviderSetupQueryOptions(businessId));
	const setup = $derived(settingsQuery.data);
	const saved = $derived(setup?.settings);
	const isPending = $derived(settingsQuery.isPending || providerQuery.isPending);
	const isError = $derived(settingsQuery.isError || providerQuery.isError);
	const retry = () => Promise.all([settingsQuery.refetch(), providerQuery.refetch()]);

	const currencyOk = $derived(setup?.currency === 'RUB');
	const connectionOk = $derived(providerQuery.data?.provider?.status === 'connected');
	/** Online payments can be switched on only with RUB and a working YooKassa connection. */
	const canEnable = $derived(currencyOk && connectionOk);

	// ── Form state ──────────────────────────────────────────────────
	let enabled = $state(false);
	let requirement = $state<Exclude<PaymentRequirement, 'none'>>('required');
	let amountMode = $state<PaymentAmountMode>('full');
	let depositType = $state<DepositType>('percent');
	let depositValue = $state('');
	// Not shown on this page: saved as they are, so a value set through the API is kept.
	let captureMode = $state<CaptureMode>('immediate');
	// A number input binds a number, or null while empty
	let holdMinutes = $state<number | null>(PAYMENT_SETTINGS_INPUT_LIMITS.holdMaxMinutes);
	let receiptsEnabled = $state(false);
	let vatCode = $state('1');
	let taxSystemCode = $state('none');

	function load(settings: PaymentSettingsResponse) {
		enabled = settings.onlinePaymentsEnabled;
		requirement = settings.paymentRequirement === 'optional' ? 'optional' : 'required';
		amountMode = settings.paymentAmount;
		// The dashboard sets a deposit as a percentage only; a fixed amount saved
		// earlier has to be entered again as a percentage.
		depositType = 'percent';
		depositValue = settings.depositType === 'percent' ? settings.depositValue : '';
		captureMode = settings.captureMode;
		holdMinutes = settings.pendingPaymentTimeoutMins;
		receiptsEnabled = settings.receipts.enabled;
		vatCode = String(settings.receipts.vatCode);
		taxSystemCode =
			settings.receipts.taxSystemCode === null ? 'none' : String(settings.receipts.taxSystemCode);
	}

	$effect(() => {
		if (saved) load(saved);
	});

	const input = $derived<PaymentSettingsInput>({
		onlinePaymentsEnabled: enabled,
		// Turning payments off keeps the chosen requirement for next time
		paymentRequirement: requirement,
		paymentAmount: amountMode,
		depositType,
		depositValue: depositValue.trim().replace(',', '.'),
		captureMode,
		pendingPaymentTimeoutMins: holdMinutes ?? 0,
		receipts: {
			enabled: receiptsEnabled,
			vatCode: Number(vatCode),
			taxSystemCode: taxSystemCode === 'none' ? null : Number(taxSystemCode),
			paymentSubject: 'service'
		}
	});

	/** The saved settings in the same shape and key order as `input`, to spot changes. */
	function toInput(settings: PaymentSettingsResponse): PaymentSettingsInput {
		return {
			onlinePaymentsEnabled: settings.onlinePaymentsEnabled,
			paymentRequirement: settings.paymentRequirement === 'optional' ? 'optional' : 'required',
			paymentAmount: settings.paymentAmount,
			depositType: settings.depositType,
			depositValue: settings.depositValue,
			captureMode: settings.captureMode,
			pendingPaymentTimeoutMins: settings.pendingPaymentTimeoutMins,
			receipts: {
				enabled: settings.receipts.enabled,
				vatCode: settings.receipts.vatCode,
				taxSystemCode: settings.receipts.taxSystemCode,
				paymentSubject: 'service'
			}
		};
	}

	const isDirty = $derived(!!saved && JSON.stringify(toInput(saved)) !== JSON.stringify(input));

	const depositValid = $derived.by(() => {
		if (amountMode !== 'deposit') return true;
		const text = input.depositValue;
		if (!/^\d+(\.\d{1,2})?$/.test(text)) return false;
		const value = Number(text);
		return depositType === 'percent' ? value > 0 && value < 100 : value > 0;
	});

	const valid = $derived(depositValid && (!enabled || canEnable));

	const saveMutation = createMutation(() => ({
		...updatePaymentSettingsMutationOptions(),
		onSuccess: () => {
			toast.success(m.payments_settings_saved());
			void queryClient.invalidateQueries({ queryKey: paymentSettingsKey(businessId) });
		},
		onError: (error) => toast.error(error.response?.data?.message ?? m.common_save_failed())
	}));

	function save() {
		if (!businessId || !valid || saveMutation.isPending) return;
		saveMutation.mutate({ businessId, settings: input });
	}

	// ── Options ─────────────────────────────────────────────────────
	const amountOptions = $derived([
		{ value: 'full' as const, label: m.payments_amount_full() },
		{ value: 'deposit' as const, label: m.payments_amount_deposit() }
	]);
	// YooKassa's vat_code values
	const vatOptions = $derived([
		{ value: '1', label: m.payments_vat_none() },
		{ value: '2', label: m.payments_vat_rate({ rate: '0%' }) },
		{ value: '3', label: m.payments_vat_rate({ rate: '10%' }) },
		{ value: '4', label: m.payments_vat_rate({ rate: '20%' }) },
		{ value: '5', label: m.payments_vat_calculated({ rate: '10/110' }) },
		{ value: '6', label: m.payments_vat_calculated({ rate: '20/120' }) },
		{ value: '7', label: m.payments_vat_rate({ rate: '5%' }) },
		{ value: '8', label: m.payments_vat_rate({ rate: '7%' }) },
		{ value: '9', label: m.payments_vat_calculated({ rate: '5/105' }) },
		{ value: '10', label: m.payments_vat_calculated({ rate: '7/107' }) },
		{ value: '11', label: m.payments_vat_rate({ rate: '22%' }) },
		{ value: '12', label: m.payments_vat_calculated({ rate: '22/122' }) }
	]);
	// YooKassa's tax_system_code values
	const taxSystemOptions = $derived([
		{ value: 'none', label: m.payments_tax_system_unset() },
		{ value: '1', label: m.payments_tax_system_1() },
		{ value: '2', label: m.payments_tax_system_2() },
		{ value: '3', label: m.payments_tax_system_3() },
		{ value: '4', label: m.payments_tax_system_4() },
		{ value: '5', label: m.payments_tax_system_5() },
		{ value: '6', label: m.payments_tax_system_6() }
	]);

	const fieldsDisabled = $derived(!setup || saveMutation.isPending);
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<div class="flex flex-col gap-1">
			<h1 class="text-base font-semibold">{m.payments_booking_page_title()}</h1>
			<p class="text-xs text-muted-foreground">{m.payments_booking_page_subtitle()}</p>
		</div>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				disabled={!isDirty || saveMutation.isPending}
				onclick={() => saved && load(saved)}
			>
				{m.common_cancel()}
			</Button>
			<Button size="sm" disabled={!isDirty || !valid || saveMutation.isPending} onclick={save}>
				{saveMutation.isPending ? m.common_saving() : m.common_save()}
			</Button>
		</div>
	</div>

	<div class="flex w-full max-w-3xl flex-col gap-6 px-4 py-4 sm:px-6">
		{#if isPending}
			<Skeleton class="h-64 w-full" />
		{:else if isError || !setup}
			<div class="flex flex-col items-center gap-2 py-16 text-center">
				<span class="text-xs text-muted-foreground">{m.payments_setup_load_failed()}</span>
				<Button variant="outline" size="sm" onclick={retry}>
					{m.payments_retry()}
				</Button>
			</div>
		{:else}
			{#if !canEnable}
				<div
					role="status"
					class="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200"
				>
					<AlertTriangle size={15} class="mt-px shrink-0" />
					<div class="flex flex-col gap-1">
						{#if !connectionOk}
							<p>
								{m.payments_booking_page_needs_provider()}
								<a
									href={resolve('/home/integrations')}
									class="font-medium underline underline-offset-2"
								>
									{m.payments_booking_page_connect_link()}
								</a>
							</p>
						{/if}
						{#if !currencyOk}
							<p>
								{m.payments_currency_rub_required({ currency: setup.currency })}
								<a
									href={resolve('/home/settings/brand/location')}
									class="font-medium underline underline-offset-2"
								>
									{m.payments_change_currency()}
								</a>
							</p>
						{/if}
					</div>
				</div>
			{/if}

			<!-- Enable -->
			<div class="flex items-start gap-3">
				<Switch
					id="online-payments-enabled"
					bind:checked={enabled}
					disabled={fieldsDisabled || (!canEnable && !enabled)}
					class="mt-0.5"
				/>
				<label for="online-payments-enabled" class="flex flex-col gap-0.5">
					<span class="text-xs font-medium">{m.payments_accept()}</span>
					<span class="text-xs text-muted-foreground">{m.payments_accept_hint()}</span>
				</label>
			</div>

			<!-- Requirement -->
			<div class="flex flex-col gap-2">
				<span class="text-xs font-semibold">{m.payments_requirement_title()}</span>
				<div class="flex items-start gap-3">
					<Switch
						id="payment-required"
						checked={requirement === 'required'}
						onCheckedChange={(checked) => (requirement = checked ? 'required' : 'optional')}
						disabled={fieldsDisabled}
						class="mt-0.5"
					/>
					<label for="payment-required" class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.payments_requirement_required()}</span>
						<span class="text-xs text-muted-foreground">
							{requirement === 'required'
								? m.payments_requirement_required_hint()
								: m.payments_requirement_optional_hint()}
						</span>
					</label>
				</div>
			</div>

			<!-- Amount -->
			<div class="flex flex-col gap-1.5">
				<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
					<div class="flex flex-col gap-0.5">
						<span class="text-xs font-semibold" id="payment-amount-label">
							{m.payments_amount_title()}
						</span>
						<span class="text-xs text-muted-foreground">
							{amountMode === 'deposit'
								? m.payments_amount_deposit_hint()
								: m.payments_amount_full_hint()}
						</span>
					</div>
					<div class="flex shrink-0 items-center gap-2">
						{#if amountMode === 'deposit'}
							<div class="relative">
								<Input
									inputmode="decimal"
									bind:value={depositValue}
									disabled={fieldsDisabled}
									aria-label={m.payments_deposit_percent()}
									aria-invalid={!depositValid}
									placeholder="30"
									class="w-20 pr-7 text-xs"
								/>
								<span
									class="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground"
								>
									%
								</span>
							</div>
						{/if}
						<Select.Root type="single" bind:value={amountMode} disabled={fieldsDisabled}>
							<Select.Trigger class="w-40 text-xs" aria-labelledby="payment-amount-label">
								{amountOptions.find((o) => o.value === amountMode)?.label}
							</Select.Trigger>
							<Select.Content>
								{#each amountOptions as option (option.value)}
									<Select.Item value={option.value}>{option.label}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					</div>
				</div>
				{#if amountMode === 'deposit' && !depositValid}
					<span class="text-xs text-destructive sm:text-right" role="alert">
						{m.payments_deposit_percent_invalid()}
					</span>
				{/if}
			</div>

			<!-- Receipts -->
			<div class="flex flex-col gap-3 border-t pt-4">
				<div class="flex items-start gap-3">
					<Switch
						id="receipts-enabled"
						bind:checked={receiptsEnabled}
						disabled={fieldsDisabled}
						class="mt-0.5"
					/>
					<label for="receipts-enabled" class="flex flex-col gap-0.5">
						<span class="text-xs font-medium">{m.payments_receipts()}</span>
						<span class="text-xs text-muted-foreground">{m.payments_receipts_hint()}</span>
					</label>
				</div>
				{#if receiptsEnabled}
					<div class="flex flex-wrap gap-4 pl-12">
						<div class="flex flex-col gap-1">
							<span class="text-xs font-medium" id="vat-label">{m.payments_vat_code()}</span>
							<Select.Root type="single" bind:value={vatCode} disabled={fieldsDisabled}>
								<Select.Trigger class="w-56 text-xs" aria-labelledby="vat-label">
									{vatOptions.find((o) => o.value === vatCode)?.label}
								</Select.Trigger>
								<Select.Content>
									{#each vatOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</div>
						<div class="flex flex-col gap-1">
							<span class="text-xs font-medium" id="tax-system-label">
								{m.payments_tax_system()}
							</span>
							<Select.Root type="single" bind:value={taxSystemCode} disabled={fieldsDisabled}>
								<Select.Trigger class="w-72 text-xs" aria-labelledby="tax-system-label">
									{taxSystemOptions.find((o) => o.value === taxSystemCode)?.label}
								</Select.Trigger>
								<Select.Content>
									{#each taxSystemOptions as option (option.value)}
										<Select.Item value={option.value}>{option.label}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</div>
						<p class="w-full text-xs text-muted-foreground">{m.payments_receipts_contact_note()}</p>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>
