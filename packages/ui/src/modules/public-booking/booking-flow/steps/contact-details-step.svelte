<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { safeExternalUrl } from '@pikslots/shared';
	import { splitAround } from '$lib/i18n/locale';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Switch } from '$lib/components/ui/switch/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { z } from 'zod';
	import type {
		BookingContactFields,
		CustomContactField,
		PublicBookingContact,
		StandardContactField
	} from '@pikslots/shared';
	import type { Snippet } from 'svelte';
	import type { ContactDetails } from '../booking-flow-state.svelte';
	import type { PublicBusiness } from '../../types';
	import Checkbox from '$lib/components/ui/checkbox/checkbox.svelte';
	import { Label } from 'bits-ui';
	import { toast } from 'svelte-sonner';
	import CalendarCheck from '@tabler/icons-svelte/icons/calendar-check';
	import ArrowRight from '@tabler/icons-svelte/icons/arrow-right';
	import Loader from '@tabler/icons-svelte/icons/loader-2';
	import CreditCard from '@tabler/icons-svelte/icons/credit-card';
	import type { PublicPaymentOptionsResponse } from '@pikslots/shared';
	import { formatMoney } from '../../../payments/payment-format';
	import { amountDue, takesPayment } from '../../payment/amount-due';

	type StandardFieldKey = 'firstName' | 'lastName' | 'email' | 'phone' | 'address';

	/** How a checkbox or switch answer is sent and stored. */
	const CHECKED = 'true';
	const UNCHECKED = 'false';

	const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
	const PHONE_REGEX = /^[+\d][\d\s().-]*$/;

	const MESSAGES: Record<StandardFieldKey, string> = {
		firstName: m.public_first_name_required(),
		lastName: m.public_last_name_required(),
		email: m.public_email_required(),
		phone: m.public_phone_required(),
		address: m.public_address_required()
	};

	let {
		contact,
		business,
		fields,
		brandColor,
		buttonShape,
		submit,
		summary,
		payment = null,
		payNow = $bindable(true),
		onSubmit
	}: {
		contact: ContactDetails;
		business: PublicBusiness;
		fields: BookingContactFields;
		brandColor: string;
		buttonShape: string;
		/**
		 * Sends the booking and resolves to its reference, or to `null` when the
		 * caller already dealt with a failure itself. Any thrown error is shown as a toast.
		 */
		submit: (contact: PublicBookingContact, termsAccepted?: boolean) => Promise<string | null>;
		/** What is being booked, shown beside the form. */
		summary: Snippet;
		/** The booking page's online payment options and the price being booked (major units). */
		payment?: { options: PublicPaymentOptionsResponse; price: number } | null;
		/** When payment is optional: whether the customer chose to pay now. */
		payNow?: boolean;
		onSubmit: (bookingReference: string) => void;
	} = $props();

	const paymentOptions = $derived(payment?.options ?? null);
	const paysOnline = $derived(takesPayment(paymentOptions, payment?.price ?? 0, payNow));
	const offersChoice = $derived(
		!!paymentOptions?.enabled &&
			paymentOptions.requirement === 'optional' &&
			(payment?.price ?? 0) > 0
	);
	const due = $derived(paymentOptions && payment ? amountDue(paymentOptions, payment.price) : null);
	const dueText = $derived(
		due && paymentOptions ? formatMoney(due.amount, paymentOptions.currency) : ''
	);
	/** Receipts are on: the customer must leave an email or a phone to get theirs. */
	const contactRequired = $derived(paysOnline && !!paymentOptions?.contactRequired);
	// Without an email or phone field there'd be no way to leave one, so the email field shows
	const forceEmail = $derived(contactRequired && !fields.email.enabled && !fields.phone.enabled);

	let isChecked = $state<boolean>(false);
	let isPending = $state(false);

	const standardFields = $derived([
		{
			key: 'firstName' as const,
			label: m.public_first_name(),
			type: 'text',
			placeholder: m.public_first_name_placeholder(),
			...fields.name
		},
		{
			key: 'lastName' as const,
			label: m.public_last_name(),
			type: 'text',
			placeholder: m.public_last_name_placeholder(),
			...fields.name
		},
		{
			key: 'phone' as const,
			label: m.public_phone(),
			type: 'tel',
			placeholder: m.public_phone_placeholder(),
			...fields.phone
		},
		{
			key: 'email' as const,
			label: m.public_email(),
			type: 'email',
			placeholder: m.public_email_placeholder(),
			...fields.email,
			enabled: fields.email.enabled || forceEmail
		},
		{
			key: 'address' as const,
			label: m.public_address(),
			type: 'text',
			placeholder: m.public_address_placeholder(),
			...fields.address
		}
	]);

	const customFields = $derived(fields.customFields.filter((field) => field.enabled));
	const businessTermsAndCondition = $derived(business.bookingLabelOverrides.termsAndConditions);
	/** The terms link, kept only when it is a real http(s) link. */
	const termsHref = $derived(safeExternalUrl(businessTermsAndCondition.link));

	const agreeTo = splitAround((terms) => m.public_agree_to({ terms }));
	const touched = $state<Record<string, boolean>>({});

	const isToggle = (field: CustomContactField) =>
		field.type === 'checkbox' || field.type === 'switch';

	$effect(() => {
		for (const field of customFields) {
			if (!Object.hasOwn(contact.customFields, field.label)) {
				contact.customFields[field.label] = isToggle(field) ? UNCHECKED : '';
			}
		}
	});

	function isFieldChecked(label: string) {
		return contact.customFields[label] === CHECKED;
	}

	function setFieldChecked(label: string, checked: boolean) {
		contact.customFields[label] = checked ? CHECKED : UNCHECKED;
		touched[label] = true;
	}

	function customFieldSchema(field: CustomContactField): z.ZodType<string> {
		const label = field.label;
		if (isToggle(field)) {
			return field.required
				? z.literal(CHECKED, { error: m.public_field_must_check({ label }) })
				: z.enum([CHECKED, UNCHECKED]);
		}
		if (field.type === 'select') {
			const options = field.options ?? [];
			const chosen = z
				.string()
				.refine((value) => options.includes(value), m.public_field_required({ label }));
			return field.required ? chosen : z.union([z.literal(''), chosen]);
		}
		return field.required
			? z.string().trim().min(1, m.public_field_required({ label }))
			: z.string();
	}

	// _____zod validation__________________________

	function fieldSchema(key: StandardFieldKey, config: StandardContactField) {
		if (key === 'email') {
			const email = z.string().trim().regex(EMAIL_REGEX, m.public_email_invalid());
			return config.required
				? z.string().trim().min(1, MESSAGES.email).regex(EMAIL_REGEX, m.public_email_invalid())
				: z.union([z.literal(''), email]);
		}

		if (key === 'phone') {
			const phone = z.string().trim().regex(PHONE_REGEX, m.public_phone_invalid());
			return config.required
				? z.string().trim().min(1, MESSAGES.phone).regex(PHONE_REGEX, m.public_phone_invalid())
				: z.union([z.literal(''), phone]);
		}

		if (!config.enabled) return z.union([z.string(), z.number()]);
		return config.required
			? z.string().trim().min(1, MESSAGES[key])
			: z.union([z.string(), z.number()]);
	}

	const schema = $derived(
		z.object({
			firstName: fieldSchema('firstName', fields.name),
			lastName: fieldSchema('lastName', fields.name),
			email: fieldSchema('email', fields.email),
			phone: fieldSchema('phone', fields.phone),
			address: fieldSchema('address', fields.address),
			customFields: z.object(
				customFields.reduce<Record<string, z.ZodType<string>>>((shape, field) => {
					shape[field.label] = customFieldSchema(field);
					return shape;
				}, {})
			)
		})
	);

	const payload = $derived.by(() => ({
		firstName: contact.firstName ?? '',
		lastName: contact.lastName ?? '',
		email: contact.email ?? '',
		phone: contact.phone ?? '',
		address: contact.address ?? '',
		customFields: Object.fromEntries(
			customFields.map((field) => [
				field.label,
				typeof contact.customFields[field.label] === 'string'
					? contact.customFields[field.label]
					: isToggle(field)
						? UNCHECKED
						: ''
			])
		)
	}));

	const validation = $derived.by(() => {
		const result = schema.safeParse(payload);
		const errors: Record<string, string> = {};
		if (!result.success) {
			for (const issue of result.error.issues) {
				const isCustom = issue.path[0] === 'customFields';
				const key = isCustom ? issue.path[1] : issue.path[0];
				if (key !== undefined && !(key in errors)) {
					errors[String(key)] = issue.message;
				}
			}
		}
		const contactMissing =
			contactRequired && !payload.email.trim() && !String(payload.phone).trim();
		return { valid: result.success && !contactMissing, errors, contactMissing };
	});

	const isValid = $derived(validation.valid);
	const termsRequired = $derived(businessTermsAndCondition.requireTermsAcceptance);
	const canSubmit = $derived(isValid && !termsRequired ? true : isValid && isChecked);
	const buttonRadius = $derived(
		buttonShape.trim() === 'pill'
			? 'rounded-full'
			: buttonShape.trim() === 'rounded'
				? 'rounded-xl'
				: 'rounded-none'
	);

	async function handleSubmit() {
		if (!canSubmit || isPending) return;

		isPending = true;
		try {
			const reference = await submit(
				{
					firstName: contact.firstName.trim(),
					lastName: contact.lastName.trim(),
					email: contact.email?.trim() || null,
					phone: contact.phone?.trim() || null,
					address: contact.address?.trim() || null,
					customFields: Object.fromEntries(
						customFields.map((field) => [field.label, payload.customFields[field.label].trim()])
					)
				},
				termsRequired ? isChecked : undefined
			);
			if (reference === null) return;

			// When a payment follows, the booking is confirmed once it's paid
			if (!paysOnline) toast.success(m.public_booking_confirmed_toast());
			onSubmit(reference);
		} catch (error) {
			const message =
				(error as { response?: { data?: { message?: string } } })?.response?.data?.message ??
				m.public_booking_failed();
			toast.error(message);
		} finally {
			isPending = false;
		}
	}
</script>

<div class="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_18rem]">
	<div class="flex flex-col gap-4">
		<h2 class="text-lg font-semibold">{m.public_your_details()}</h2>

		<FieldGroup class="max-w-sm">
			{#each standardFields as field (field.key)}
				{#if field.enabled}
					<Field>
						<FieldLabel>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						<Input
							type={field.type}
							bind:value={contact[field.key]}
							placeholder={field.placeholder}
							onblur={() => (touched[field.key] = true)}
						/>
						{#if touched[field.key] && Object.hasOwn(validation.errors, field.key)}
							<FieldError>{validation.errors[field.key]}</FieldError>
						{/if}
					</Field>
				{/if}
			{/each}

			{#each customFields as field, i (i)}
				{@const id = `custom-field-${i}`}
				<Field>
					{#if field.type === 'checkbox'}
						<div class="flex items-center gap-2">
							<Checkbox
								{id}
								bind:checked={
									() => isFieldChecked(field.label),
									(checked) => setFieldChecked(field.label, checked)
								}
							/>
							<FieldLabel for={id}>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						</div>
					{:else if field.type === 'switch'}
						<FieldLabel for={id}>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						<div class="flex items-center gap-2">
							<Switch
								{id}
								bind:checked={
									() => isFieldChecked(field.label),
									(checked) => setFieldChecked(field.label, checked)
								}
							/>
							<span class="text-xs text-muted-foreground">
								{isFieldChecked(field.label) ? m.public_switch_on() : m.public_switch_off()}
							</span>
						</div>
					{:else if field.type === 'select'}
						<FieldLabel for={id}>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						<Select.Root
							type="single"
							bind:value={contact.customFields[field.label]}
							onValueChange={() => (touched[field.label] = true)}
						>
							<Select.Trigger {id} class="w-full">
								{contact.customFields[field.label] || m.public_select_option()}
							</Select.Trigger>
							<!-- Portalled into booking-theme-wrapper, so the list takes the brand theme -->
							<Select.Content portalProps={{ to: '[data-booking-theme]' }}>
								{#each field.options ?? [] as option (option)}
									<Select.Item value={option} label={option}>{option}</Select.Item>
								{/each}
							</Select.Content>
						</Select.Root>
					{:else if field.type === 'textarea'}
						<FieldLabel for={id}>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						<Textarea
							{id}
							bind:value={contact.customFields[field.label]}
							placeholder={field.label}
							onblur={() => (touched[field.label] = true)}
						/>
					{:else}
						<FieldLabel for={id}>{field.label}{field.required ? ' *' : ''}</FieldLabel>
						<Input
							{id}
							bind:value={contact.customFields[field.label]}
							placeholder={field.label}
							onblur={() => (touched[field.label] = true)}
						/>
					{/if}
					{#if touched[field.label] && Object.hasOwn(validation.errors, field.label)}
						<FieldError>{validation.errors[field.label]}</FieldError>
					{/if}
				</Field>
			{/each}
		</FieldGroup>
		{#if businessTermsAndCondition.label.length > 0}
			<div class="items- flex justify-start gap-2 p-2">
				<Checkbox
					bind:checked={isChecked}
					id="terms"
					aria-labelledby="terms-label"
					class="data-[state=unchecked]:border-border-input data-[state=unchecked]:hover:border-dark-40 peer inline-flex size-5.25 items-center justify-center rounded-xl border border-muted bg-foreground transition-all  duration-150 ease-in-out active:scale-[0.98] data-[state=unchecked]:bg-background"
				/>
				<div class="flex flex-col justify-start gap-2">
					<Label.Root
						id="terms-label"
						for="terms"
						class="text-sm  leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
					>
						<!-- eslint-disable svelte/no-navigation-without-resolve -- an external link the business entered, checked by safeExternalUrl() -->
						{agreeTo[0]}<a
							href={termsHref}
							class="text-sm underline decoration-2 underline-offset-4"
							style={`color: ${brandColor}`}
						>
							{businessTermsAndCondition.label}
						</a>{agreeTo[1]}
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					</Label.Root>
				</div>
			</div>
		{/if}

		{#if paymentOptions?.enabled && due && (payment?.price ?? 0) > 0}
			<div class="flex max-w-sm flex-col gap-2 border p-3">
				<span class="flex items-center gap-2 text-sm font-semibold">
					<CreditCard class="size-4" />
					{m.public_payment_title()}
				</span>
				{#if offersChoice}
					<div class="flex flex-col gap-2" role="radiogroup" aria-label={m.public_payment_title()}>
						<label class="flex cursor-pointer items-start gap-2 text-sm">
							<input
								type="radio"
								name="pay-now"
								checked={payNow}
								onchange={() => (payNow = true)}
								class="mt-1"
								style="accent-color: {brandColor}"
							/>
							<span class="flex flex-col">
								<span class="font-medium">
									{due.deposit
										? m.public_payment_pay_deposit_now({ amount: dueText })
										: m.public_payment_pay_now({ amount: dueText })}
								</span>
								<span class="text-xs text-muted-foreground">{m.public_payment_pay_now_hint()}</span>
							</span>
						</label>
						<label class="flex cursor-pointer items-start gap-2 text-sm">
							<input
								type="radio"
								name="pay-now"
								checked={!payNow}
								onchange={() => (payNow = false)}
								class="mt-1"
								style="accent-color: {brandColor}"
							/>
							<span class="flex flex-col">
								<span class="font-medium">{m.public_payment_pay_later()}</span>
								<span class="text-xs text-muted-foreground">
									{m.public_payment_pay_later_hint()}
								</span>
							</span>
						</label>
					</div>
				{:else if paysOnline}
					<p class="text-sm">
						{due.deposit
							? m.public_payment_deposit_due({ amount: dueText })
							: m.public_payment_full_due({ amount: dueText })}
					</p>
				{/if}
				{#if paysOnline}
					<p class="text-xs text-muted-foreground">
						{m.public_payment_hold_note({ minutes: paymentOptions.holdMinutes })}
					</p>
				{/if}
				{#if contactRequired}
					<p
						class="text-xs {validation.contactMissing
							? 'text-destructive'
							: 'text-muted-foreground'}"
					>
						{m.public_payment_contact_required()}
					</p>
				{/if}
			</div>
		{/if}

		<div class="flex max-w-sm flex-col gap-2 pt-2">
			<Button
				size="lg"
				class="group h-11 w-full gap-2 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:brightness-110 active:translate-y-0 active:scale-[0.99] disabled:translate-y-0 disabled:shadow-none {buttonRadius}"
				style="background-color: {brandColor}; --tw-shadow-color: color-mix(in srgb, {brandColor} 35%, transparent)"
				disabled={!canSubmit || isPending}
				onclick={handleSubmit}
			>
				{#if isPending}
					<Loader class="size-4 animate-spin" />
					{m.public_confirming()}
				{:else}
					{#if paysOnline}
						<CreditCard class="size-4" />
						{m.public_continue_to_payment()}
					{:else}
						<CalendarCheck class="size-4" />
						{m.public_confirm_booking()}
					{/if}
					<ArrowRight class="size-4 transition-transform duration-200 group-hover:translate-x-1" />
				{/if}
			</Button>
			{#if !canSubmit && !isPending}
				<p class="text-center text-xs text-muted-foreground">
					{isValid ? m.public_accept_terms() : m.public_fill_required()}
				</p>
			{/if}
		</div>
	</div>

	<aside class="order-first md:sticky md:top-6 md:order-last">
		{@render summary()}
	</aside>
</div>
