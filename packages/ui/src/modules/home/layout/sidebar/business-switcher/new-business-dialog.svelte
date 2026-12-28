<script lang="ts">
	import * as Sheet from '$lib/components/ui/sheet/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import TimezoneSelect from '$lib/components/timezone-select.svelte';
	import { browserTimezone } from '$lib/timezone';
	import { createMutation } from '@tanstack/svelte-query';
	import type { BusinessIndustry } from '@pikslots/shared';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { registerBusinessMutationOptions } from '../../../../api/business/register.business.mutation';
	import { CreateBusinessFormSchema } from './validations/schema';
	import { m } from '$lib/paraglide/messages';
	import { LANGUAGE_OPTIONS, currentLanguage } from '$lib/i18n/languages';

	let {
		refetchAllBusiness,
		open = $bindable(false)
	}: { open: boolean; refetchAllBusiness: () => void } = $props();

	const INDUSTRIES: { value: BusinessIndustry; label: string }[] = [
		{ value: 'salon_and_beauty', label: m.industry_salon_and_beauty() },
		{ value: 'health_and_wellness', label: m.industry_health_and_wellness() },
		{ value: 'fitness', label: m.industry_fitness() },
		{ value: 'medical', label: m.industry_medical() },
		{ value: 'education', label: m.industry_education() },
		{ value: 'legal', label: m.industry_legal() },
		{ value: 'financial', label: m.industry_financial() },
		{ value: 'hospitality', label: m.industry_hospitality() },
		{ value: 'retail', label: m.industry_retail() },
		{ value: 'other', label: m.industry_other() }
	];

	const EMPTY_FORM = {
		businessName: '',
		slug: '',
		industry: '' as BusinessIndustry,
		defaultTimeZone: browserTimezone(),
		language: currentLanguage()
	};

	const registerMutation = createMutation(registerBusinessMutationOptions);

	const {
		form: businessForm,
		errors: businessErrors,
		enhance: businessEnhance
	} = superForm(
		{ ...EMPTY_FORM },
		{
			validators: zod(CreateBusinessFormSchema),
			SPA: true,
			resetForm: false,
			onUpdate({ form }) {
				if (form.valid) {
					registerMutation.mutate({
						slug: form.data.slug,
						name: form.data.businessName,
						industry: form.data.industry,
						language: form.data.language,
						defaultTimeZone: form.data.defaultTimeZone
					});
				}
			}
		}
	);

	$effect(() => {
		if (registerMutation.isSuccess) {
			toast.success(m.new_business_created());
			open = false;
			resetForm();
			refetchAllBusiness();
		}
		if (registerMutation.isError) {
			toast.error(registerMutation.error?.message ?? m.new_business_create_failed());
		}
	});

	function resetForm() {
		$businessForm = { ...EMPTY_FORM };
		registerMutation.reset();
	}
</script>

<Sheet.Root
	bind:open
	onOpenChange={(v) => {
		if (!v) resetForm();
	}}
>
	<Sheet.Content
		side="top"
		class="mx-auto my-12 flex w-full flex-col gap-0 sm:max-w-lg"
		interactOutsideBehavior="ignore"
		escapeKeydownBehavior="ignore"
	>
		<Sheet.Header class="px-6 pt-6">
			<Sheet.Title>{m.new_business_title()}</Sheet.Title>
			<Sheet.Description>{m.new_business_description()}</Sheet.Description>
		</Sheet.Header>

		<Separator />

		<!-- Create Business -->
		<form use:businessEnhance class="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
			<FieldGroup>
				<Field>
					<FieldLabel>{m.new_business_name_label()}</FieldLabel>
					<Input
						bind:value={$businessForm.businessName}
						placeholder={m.new_business_name_placeholder()}
					/>
					<FieldError errors={$businessErrors.businessName?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel>{m.new_business_slug_label()}</FieldLabel>
					<Input bind:value={$businessForm.slug} placeholder="joes-barbershop" />
					<FieldError errors={$businessErrors.slug?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel>{m.new_business_industry_label()}</FieldLabel>
					<Select.Root type="single" bind:value={$businessForm.industry}>
						<Select.Trigger class="w-full">
							{INDUSTRIES.find((i) => i.value === $businessForm.industry)?.label ??
								m.new_business_industry_placeholder()}
						</Select.Trigger>
						<Select.Content>
							{#each INDUSTRIES as item (item.value)}
								<Select.Item value={item.value}>{item.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					<FieldError errors={$businessErrors.industry?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel for="new-business-timezone">{m.new_business_timezone_label()}</FieldLabel>
					<TimezoneSelect id="new-business-timezone" bind:value={$businessForm.defaultTimeZone} />
					<FieldError errors={$businessErrors.defaultTimeZone?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel>{m.new_business_language_label()}</FieldLabel>
					<Select.Root type="single" bind:value={$businessForm.language}>
						<Select.Trigger class="w-full">
							{LANGUAGE_OPTIONS.find((l) => l.value === $businessForm.language)?.label}
						</Select.Trigger>
						<Select.Content>
							{#each LANGUAGE_OPTIONS as language (language.value)}
								<Select.Item value={language.value}>{language.label}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					<p class="text-xs text-muted-foreground">{m.new_business_language_hint()}</p>
					<FieldError errors={$businessErrors.language?.map((e) => ({ message: e }))} />
				</Field>
			</FieldGroup>

			<div class="border-t px-0 py-4">
				<Button type="submit" class="w-full" disabled={registerMutation.isPending}>
					{registerMutation.isPending ? m.new_business_creating() : m.new_business_create()}
				</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
