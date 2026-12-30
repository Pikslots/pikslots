<script lang="ts">
	import { tenantHostSuffix } from '$utils/tenant-host';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { onboardingSchema, industries, type OnboardingFormValues } from '../utils/schema';
	import { untrack } from 'svelte';
	import { m } from '$lib/paraglide/messages';
	import { LANGUAGE_OPTIONS } from '$lib/i18n/languages';
	import { FieldGroup, Field, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import Select from '$lib/components/ui/select/select.svelte';
	import SelectTrigger from '$lib/components/ui/select/select-trigger.svelte';
	import SelectContent from '$lib/components/ui/select/select-content.svelte';
	import SelectItem from '$lib/components/ui/select/select-item.svelte';
	import TimezoneSelect from '$lib/components/timezone-select.svelte';
	import { COUNTRY_CODES } from '$lib/phone';
	import {
		ArrowRight,
		AtSign,
		Briefcase,
		Building2,
		Eye,
		EyeOff,
		Globe,
		Languages,
		LoaderCircle,
		Lock,
		Mail,
		Phone,
		UserRound
	} from '@lucide/svelte';

	let {
		values,
		onSubmit,
		isSubmitting = false
	}: {
		values: OnboardingFormValues;
		onSubmit: () => Promise<void> | void;
		isSubmitting?: boolean;
	} = $props();

	const form = superForm<OnboardingFormValues>(
		untrack(() => ({ ...values })),
		{
			SPA: true,
			validators: zod(onboardingSchema),
			onSubmit: async ({ cancel }) => {
				const result = await form.validateForm({ update: true });
				if (!result.valid) {
					cancel();
					return;
				}
				Object.assign(values, result.data);
				await onSubmit();
			}
		}
	);

	const { form: formData, errors, enhance, submitting } = form;

	const isBusy = $derived($submitting || isSubmitting);

	let showPassword = $state(false);
	let slugEdited = $state(false);

	function slugify(value: string): string {
		return value
			.toLowerCase()
			.trim()
			.replace(/\s+/g, '-')
			.replace(/[^a-z0-9-]/g, '')
			.replace(/-+/g, '-')
			.replace(/^-|-$/g, '');
	}

	function syncSlug() {
		if (slugEdited) return;
		const slug = slugify($formData.name);
		formData.update((data) => ({ ...data, slug }));
	}
</script>

{#snippet sectionHeading(step: number, title: string, description: string)}
	<div class="flex items-start gap-3">
		<span
			class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
		>
			{step}
		</span>
		<div>
			<h3 class="text-sm font-semibold">{title}</h3>
			<p class="text-xs text-muted-foreground">{description}</p>
		</div>
	</div>
{/snippet}

<form method="POST" use:enhance class="flex flex-col gap-6">
	<FieldGroup class="gap-5">
		{@render sectionHeading(1, m.onboarding_account_title(), m.onboarding_account_description())}

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="first_name">{m.onboarding_first_name()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><UserRound /></InputGroup.Addon>
					<InputGroup.Input
						id="first_name"
						name="first_name"
						bind:value={$formData.first_name}
						placeholder={m.onboarding_first_name_placeholder()}
					/>
				</InputGroup.Root>
				<FieldError errors={$errors.first_name?.map((e) => ({ message: e }))} />
			</Field>
			<Field>
				<FieldLabel for="last_name">{m.onboarding_last_name()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><UserRound /></InputGroup.Addon>
					<InputGroup.Input
						id="last_name"
						name="last_name"
						bind:value={$formData.last_name}
						placeholder={m.onboarding_last_name_placeholder()}
					/>
				</InputGroup.Root>
				<FieldError errors={$errors.last_name?.map((e) => ({ message: e }))} />
			</Field>
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="email">{m.onboarding_work_email()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><Mail /></InputGroup.Addon>
					<InputGroup.Input
						id="email"
						name="email"
						type="email"
						bind:value={$formData.email}
						placeholder="jane@acmestudio.com"
					/>
				</InputGroup.Root>
				<FieldError errors={$errors.email?.map((e) => ({ message: e }))} />
			</Field>
			<Field>
				<FieldLabel for="phone"
					>{m.onboarding_phone()}
					<span class="font-normal text-muted-foreground">{m.common_optional()}</span></FieldLabel
				>
				<div class="flex gap-2">
					<Select type="single" bind:value={$formData.phone_country_code}>
						<SelectTrigger aria-label={m.onboarding_phone_country_code()}>
							{$formData.phone_country_code}
						</SelectTrigger>
						<SelectContent class="max-h-60 overflow-y-auto">
							{#each COUNTRY_CODES as cc (cc.code)}
								<SelectItem value={cc.code}>{cc.code} {cc.country}</SelectItem>
							{/each}
						</SelectContent>
					</Select>
					<InputGroup.Root class="flex-1">
						<InputGroup.Addon><Phone /></InputGroup.Addon>
						<InputGroup.Input
							id="phone"
							name="phone"
							type="tel"
							autocomplete="tel-national"
							bind:value={$formData.phone}
							placeholder="555 000 0000"
						/>
					</InputGroup.Root>
				</div>
				<FieldError errors={$errors.phone?.map((e) => ({ message: e }))} />
			</Field>
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="username">{m.onboarding_username()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><AtSign /></InputGroup.Addon>
					<InputGroup.Input
						id="username"
						name="username"
						bind:value={$formData.username}
						placeholder="janedoe"
					/>
				</InputGroup.Root>
				<FieldError errors={$errors.username?.map((e) => ({ message: e }))} />
			</Field>
			<Field>
				<FieldLabel for="password">{m.common_password()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><Lock /></InputGroup.Addon>
					<InputGroup.Input
						id="password"
						name="password"
						type={showPassword ? 'text' : 'password'}
						bind:value={$formData.password}
						placeholder={m.onboarding_password_placeholder()}
					/>
					<InputGroup.Addon align="inline-end">
						<InputGroup.Button
							size="icon-xs"
							aria-label={showPassword ? m.common_hide_password() : m.common_show_password()}
							onclick={() => (showPassword = !showPassword)}
						>
							{#if showPassword}<EyeOff />{:else}<Eye />{/if}
						</InputGroup.Button>
					</InputGroup.Addon>
				</InputGroup.Root>
				<FieldError errors={$errors.password?.map((e) => ({ message: e }))} />
			</Field>
		</div>

		<div class="border-t pt-6">
			{@render sectionHeading(
				2,
				m.onboarding_business_title(),
				m.onboarding_business_description()
			)}
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="biz_name">{m.new_business_name_label()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><Building2 /></InputGroup.Addon>
					<InputGroup.Input
						id="biz_name"
						name="name"
						bind:value={$formData.name}
						oninput={syncSlug}
						placeholder="Acme Studio"
					/>
				</InputGroup.Root>
				<FieldError errors={$errors.name?.map((e) => ({ message: e }))} />
			</Field>
			<Field>
				<FieldLabel for="slug">{m.onboarding_booking_page()}</FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon><Globe /></InputGroup.Addon>
					<InputGroup.Input
						id="slug"
						name="slug"
						disabled
						bind:value={$formData.slug}
						oninput={() => (slugEdited = true)}
						placeholder="acme-studio"
					/>
					<InputGroup.Addon align="inline-end">
						<InputGroup.Text>{tenantHostSuffix()}</InputGroup.Text>
					</InputGroup.Addon>
				</InputGroup.Root>
				<FieldError errors={$errors.slug?.map((e) => ({ message: e }))} />
			</Field>
		</div>

		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			<Field>
				<FieldLabel for="industry">{m.new_business_industry_label()}</FieldLabel>
				<Select type="single" bind:value={$formData.industry}>
					<SelectTrigger id="industry" class="w-full">
						<span class="flex items-center gap-2">
							<Briefcase class="size-4 text-muted-foreground" />
							{#if $formData.industry}
								{industries.find((i) => i.value === $formData.industry)?.label ??
									$formData.industry}
							{:else}
								<span class="text-muted-foreground">{m.new_business_industry_placeholder()}</span>
							{/if}
						</span>
					</SelectTrigger>
					<SelectContent>
						{#each industries as ind, i (i)}
							<SelectItem value={ind.value}>{ind.label}</SelectItem>
						{/each}
					</SelectContent>
				</Select>
				<FieldError errors={$errors.industry?.map((e) => ({ message: e }))} />
			</Field>
			<Field>
				<FieldLabel for="timezone">{m.new_business_timezone_label()}</FieldLabel>
				<TimezoneSelect id="timezone" bind:value={$formData.default_time_zone} />
				<FieldError errors={$errors.default_time_zone?.map((e) => ({ message: e }))} />
			</Field>
		</div>

		<Field>
			<FieldLabel for="language">{m.new_business_language_label()}</FieldLabel>
			<Select type="single" bind:value={$formData.language}>
				<SelectTrigger id="language" class="w-full" data-testid="onboarding-language">
					<span class="flex items-center gap-2">
						<Languages class="size-4 text-muted-foreground" />
						{LANGUAGE_OPTIONS.find((l) => l.value === $formData.language)?.label}
					</span>
				</SelectTrigger>
				<SelectContent>
					{#each LANGUAGE_OPTIONS as language (language.value)}
						<SelectItem value={language.value}>{language.label}</SelectItem>
					{/each}
				</SelectContent>
			</Select>
			<p class="text-xs text-muted-foreground">{m.new_business_language_hint()}</p>
			<FieldError errors={$errors.language?.map((e) => ({ message: e }))} />
		</Field>

		<Field class="pt-2">
			<Button type="submit" size="lg" class="w-full" disabled={isBusy}>
				{#if isBusy}
					<LoaderCircle class="animate-spin" />
					{m.onboarding_creating()}
				{:else}
					{m.onboarding_submit()}
					<ArrowRight />
				{/if}
			</Button>
		</Field>
	</FieldGroup>
</form>
