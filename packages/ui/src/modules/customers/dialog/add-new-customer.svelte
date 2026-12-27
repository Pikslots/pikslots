<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { countryLabel, sortedCountries } from '../utils/countries';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { businessStore } from '$stores/business.svelte';
	import { registerCustomerMutationOptions } from '../../api/customer/register.customer.mutation';
	import XIcon from '@lucide/svelte/icons/x';
	import { UserRoundPlus } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import UserIcon from '@tabler/icons-svelte/icons/user';
	import { IconFileImport } from '@tabler/icons-svelte';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import Phone from '@tabler/icons-svelte/icons/phone';
	import Mail from '@tabler/icons-svelte/icons/mail';
	import World from '@tabler/icons-svelte/icons/world';
	import BrandInstagram from '@tabler/icons-svelte/icons/brand-instagram';
	import BrandFacebook from '@tabler/icons-svelte/icons/brand-facebook';
	import BrandX from '@tabler/icons-svelte/icons/brand-x';
	import BrandYoutube from '@tabler/icons-svelte/icons/brand-youtube';
	import BrandLinkedin from '@tabler/icons-svelte/icons/brand-linkedin';
	import { AddCustomerSchema } from '../validations/add-customer-schema';
	import AddCustomerProfileImage from './add-customer-profile-image.svelte';
	import { uploadAvatarMutationOptions } from '../../api/s3/upload.avatar.mutation';

	//____var____________________________
	const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
	const MAX_SIZE_MB = 10;

	const COUNTRY_CODES = [
		{ code: '+1', country: 'US' },
		{ code: '+44', country: 'GB' },
		{ code: '+92', country: 'PK' },
		{ code: '+91', country: 'IN' },
		{ code: '+61', country: 'AU' },
		{ code: '+49', country: 'DE' },
		{ code: '+33', country: 'FR' },
		{ code: '+971', country: 'AE' },
		{ code: '+966', country: 'SA' }
	] as const;

	type ExtraField =
		| 'phone'
		| 'email'
		| 'website'
		| 'instagram'
		| 'facebook'
		| 'x'
		| 'youtube'
		| 'linkedin';

	const ADD_ITEMS: { key: ExtraField; label: string; icon: typeof Phone }[] = [
		{ key: 'phone', label: m.customers_field_phone(), icon: Phone },
		{ key: 'email', label: m.customers_field_email(), icon: Mail },
		{ key: 'website', label: m.customers_field_website(), icon: World },
		{ key: 'instagram', label: 'Instagram', icon: BrandInstagram },
		{ key: 'facebook', label: 'Facebook', icon: BrandFacebook },
		{ key: 'x', label: 'X', icon: BrandX },
		{ key: 'youtube', label: 'YouTube', icon: BrandYoutube },
		{ key: 'linkedin', label: 'LinkedIn', icon: BrandLinkedin }
	];

	let {
		open = $bindable(false),
		onCreated,
		onImport,
		initialName = ''
	}: {
		open: boolean;
		initialName?: string; // Fills first and last name on open, e.g. from a search that found no one.
		/** Called with the new customer, e.g. to add them as a class guest straight away. */
		onCreated?: (customer: { id: string; name: string; email: string | null }) => void;
		/** Opens the CSV import instead. The footer button is hidden without it. */
		onImport?: () => void;
	} = $props();

	let extraFields = $state(new Set<ExtraField>());
	let customerProfileImageDialog = $state<boolean>(false);
	let imageFile = $state<File | null>(null);
	let previewUrl = $state<string | null>(null);
	let fileInput: HTMLInputElement | undefined = $state();

	const queryClient = useQueryClient();
	const registerMutation = createMutation(() => registerCustomerMutationOptions());
	const uploadMutation = createMutation(() => uploadAvatarMutationOptions());

	const { form, errors, enhance } = superForm(
		{
			firstName: '',
			lastName: '',
			countryCode: '+92',
			phone: '',
			email: '',
			company: '',
			country: 'Pakistan',
			address: '',
			city: '',
			state: '',
			zipCode: '',
			additionalPhone: '',
			additionalEmail: '',
			website: '',
			instagram: '',
			facebook: '',
			x: '',
			youtube: '',
			linkedin: ''
		},
		{
			validators: zod(AddCustomerSchema),
			SPA: true,
			resetForm: false,
			onUpdate: async ({ form }) => {
				if (form.valid) {
					let avaterKey = '';
					const phone = form.data.phone ? `${form.data.countryCode} ${form.data.phone}` : null;
					const socialLinks: Record<string, string> = {};
					if (form.data.website) socialLinks['website'] = form.data.website;
					if (form.data.instagram) socialLinks['instagram'] = form.data.instagram;
					if (form.data.facebook) socialLinks['facebook'] = form.data.facebook;
					if (form.data.x) socialLinks['x'] = form.data.x;
					if (form.data.youtube) socialLinks['youtube'] = form.data.youtube;
					if (form.data.linkedin) socialLinks['linkedin'] = form.data.linkedin;

					if (imageFile && businessStore.selectedBusiness?.slug) {
						avaterKey = await uploadMutation.mutateAsync({
							folder: 'customer',
							file: imageFile,
							businessSlug: businessStore.selectedBusiness.slug,
							type: 'profile_image',
							id: null
						});
					}
					let created;
					try {
						created = await registerMutation.mutateAsync({
							firstName: form.data.firstName,
							lastName: form.data.lastName,
							profileImageUrl: avaterKey,
							email: form.data.email || null,
							additionalEmail: form.data.additionalEmail || null,
							primaryPhone: phone,
							additionalPhone: form.data.additionalPhone || null,
							company: form.data.company || null,
							country: form.data.country || null,
							address: form.data.address || null,
							city: form.data.city || null,
							state: form.data.state || null,
							zipCode: form.data.zipCode || null,
							notes: null,
							customerSocialLinks: socialLinks,
							businessId: businessStore.selectedBusiness?.id ?? ''
						});
					} catch (error) {
						const message = (error as { response?: { data?: { message?: string } } })?.response
							?.data?.message;
						toast.error(message ?? m.customers_add_failed());
						return;
					}
					handleCreated(created.id, form.data);
				}
			}
		}
	);

	// Runs once per save. This used to be an $effect on `isSuccess`, but it read $form and
	// then reset it (and `onCreated` writes the caller's state), so it re-ran itself
	// endlessly before the mutation reset landed, freezing the page.
	function handleCreated(id: string, data: { firstName: string; lastName: string; email: string }) {
		toast.success(m.customers_added());
		queryClient.invalidateQueries({
			queryKey: ['customers', businessStore.selectedBusiness?.id]
		});
		onCreated?.({
			id,
			name: `${data.firstName} ${data.lastName}`.trim(),
			email: data.email || null
		});
		open = false;
		resetForm();
	}

	// Runs on open only; untrack keeps typing in the name fields from re-running it
	$effect(() => {
		if (!open) return;
		const name = initialName.trim();
		if (!name) return;
		untrack(() => {
			if ($form.firstName || $form.lastName) return;
			const [first, ...rest] = name.split(/\s+/);
			$form.firstName = first;
			$form.lastName = rest.join(' ');
		});
	});

	function addField(key: ExtraField) {
		extraFields = new Set([...extraFields, key]);
	}

	function resetForm() {
		$form = {
			firstName: '',
			lastName: '',
			countryCode: '+92',
			phone: '',
			email: '',
			company: '',
			country: 'Pakistan',
			address: '',
			city: '',
			state: '',
			zipCode: '',
			additionalPhone: '',
			additionalEmail: '',
			website: '',
			instagram: '',
			facebook: '',
			x: '',
			youtube: '',
			linkedin: ''
		};
		extraFields = new Set();
		registerMutation.reset();
		imageFile = null;
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
	}
	function handleImageChange(e: Event) {
		const target = (e.target as HTMLInputElement).files?.[0];
		if (!target) return;

		if (!ACCEPTED_TYPES.includes(target.type)) {
			toast.error(m.image_only_jpg_png());
			return;
		}
		if (target.size > MAX_SIZE_MB * 1024 * 1024) {
			toast.error(m.image_max_size({ size: MAX_SIZE_MB }));
			return;
		}

		if (previewUrl) URL.revokeObjectURL(previewUrl);
		imageFile = target;
		previewUrl = URL.createObjectURL(target);
		console.log(previewUrl);
		customerProfileImageDialog = true;
	}

	const initials = $derived($form.firstName ? $form.firstName.charAt(0).toUpperCase() : null);
	const isSaving = $derived(uploadMutation.isPending || registerMutation.isPending);
</script>

<Dialog.Root
	bind:open
	onOpenChange={(v) => {
		if (!v) resetForm();
	}}
>
	<Dialog.Content
		class="flex max-h-[92svh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
		showCloseButton={false}
	>
		<!-- Add profile image dialog -->
		<AddCustomerProfileImage
			bind:open={customerProfileImageDialog}
			bind:previewUrl
			initialFile={imageFile}
			onSave={(file) => (imageFile = file)}
		/>
		<!-- Header -->
		<div class="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
			<div class="flex min-w-0 items-center gap-3">
				<span
					class="flex size-9 shrink-0 items-center justify-center bg-primary/10 text-primary dark:bg-primary/30 dark:text-chart-1"
				>
					<UserRoundPlus class="size-4.5" />
				</span>
				<div class="min-w-0">
					<Dialog.Title class="text-base font-semibold">{m.customers_add_title()}</Dialog.Title>
					<Dialog.Description class="text-xs text-muted-foreground"
						>{m.customers_add_description()}</Dialog.Description
					>
				</div>
			</div>
			<Dialog.Close>
				{#snippet child({ props })}
					<Button variant="ghost" size="icon-sm" {...props}>
						<XIcon />
						<span class="sr-only">{m.common_close()}</span>
					</Button>
				{/snippet}
			</Dialog.Close>
		</div>

		<Separator />

		<!-- Body -->
		<div class="flex min-h-0 flex-1 flex-col overflow-y-auto sm:flex-row sm:overflow-hidden">
			<!-- Left panel -->
			<div
				class="flex shrink-0 flex-col border-b bg-muted/20 py-4 sm:w-52 sm:border-r sm:border-b-0 sm:pt-6"
			>
				<div class="flex justify-center px-4 pb-4">
					{#if imageFile}
						<Button
							class="size-18 shrink-0 cursor-pointer rounded-full bg-transparent p-0"
							onclick={() => fileInput?.click()}
						>
							<img
								src={previewUrl}
								alt={m.customers_photo_alt()}
								class="h-full w-full cursor-pointer rounded-full object-cover opacity-60 hover:opacity-100"
							/>
						</Button>
						<input
							bind:this={fileInput}
							type="file"
							accept=".jpg,.jpeg,.png"
							class="hidden"
							onchange={handleImageChange}
						/>
					{:else}
						<Avatar.Root
							class="size-16 cursor-pointer text-base opacity-60 hover:opacity-100"
							onclick={() => fileInput?.click()}
						>
							{#if initials}
								<Avatar.Fallback class="text-lg">{initials}</Avatar.Fallback>
							{:else}
								<Avatar.Fallback class="bg-muted">
									<UserIcon class="size-7 text-muted-foreground" />
								</Avatar.Fallback>
							{/if}
						</Avatar.Root>

						<input
							bind:this={fileInput}
							type="file"
							accept=".jpg,.jpeg,.png"
							class="hidden"
							onchange={handleImageChange}
						/>
					{/if}
				</div>

				<p class="-mt-1 text-center text-xs text-muted-foreground">
					{m.customers_photo_add()}
				</p>
				<div class="mt-4 hidden px-2 sm:block">
					<div class="flex items-center gap-2 rounded-none bg-muted px-3 py-2 text-sm font-medium">
						<UserIcon class="size-4" />
						{m.customers_profile()}
					</div>
				</div>
			</div>

			<!-- Right panel (form) -->
			<form use:enhance class="flex flex-1 flex-col sm:min-h-0 sm:overflow-hidden">
				<div class="flex-1 px-4 py-5 sm:overflow-y-auto sm:px-6">
					<FieldGroup>
						<!-- First / Last name -->
						<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel>{m.customers_first_name()}</FieldLabel>
								<Input
									bind:value={$form.firstName}
									placeholder={m.customers_first_name_placeholder()}
								/>
								<FieldError errors={$errors.firstName?.map((e) => ({ message: e }))} />
							</Field>
							<Field>
								<FieldLabel>{m.customers_last_name()}</FieldLabel>
								<Input
									bind:value={$form.lastName}
									placeholder={m.customers_last_name_placeholder()}
								/>
								<FieldError errors={$errors.lastName?.map((e) => ({ message: e }))} />
							</Field>
						</div>

						<!-- Primary phone -->
						<Field>
							<FieldLabel>{m.customers_primary_phone()}</FieldLabel>
							<InputGroup.Root>
								<Select.Root type="single" bind:value={$form.countryCode}>
									<Select.Trigger
										class="w-20 shrink-0 rounded-none border-0 border-r shadow-none focus:ring-0"
									>
										{$form.countryCode}
									</Select.Trigger>
									<Select.Content>
										{#each COUNTRY_CODES as cc (cc.code)}
											<Select.Item value={cc.code}>{cc.code} {cc.country}</Select.Item>
										{/each}
									</Select.Content>
								</Select.Root>
								<InputGroup.Input
									bind:value={$form.phone}
									placeholder={m.customers_phone_placeholder()}
								/>
							</InputGroup.Root>
							<FieldError errors={$errors.phone?.map((e) => ({ message: e }))} />
						</Field>

						<!-- Primary email -->
						<Field>
							<FieldLabel>{m.customers_primary_email()}</FieldLabel>
							<Input
								bind:value={$form.email}
								type="email"
								placeholder={m.customers_email_placeholder()}
							/>
							<FieldError errors={$errors.email?.map((e) => ({ message: e }))} />
						</Field>

						<!-- Company -->
						<Field>
							<FieldLabel>{m.customers_company()}</FieldLabel>
							<Input bind:value={$form.company} placeholder={m.customers_company_placeholder()} />
							<FieldError errors={$errors.company?.map((e) => ({ message: e }))} />
						</Field>
					</FieldGroup>

					<Separator class="my-5" />

					<!-- Address section -->
					<p class="mb-4 text-sm font-semibold">{m.customers_address()}</p>

					<FieldGroup>
						<!-- Country -->
						<Field>
							<FieldLabel>{m.customers_country()}</FieldLabel>
							<Select.Root type="single" bind:value={$form.country}>
								<Select.Trigger class="w-full">
									{countryLabel($form.country) || m.customers_country_placeholder()}
								</Select.Trigger>
								<Select.Content class="max-h-60">
									{#each sortedCountries() as country (country)}
										<Select.Item value={country}>{countryLabel(country)}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
							<FieldError errors={$errors.country?.map((e) => ({ message: e }))} />
						</Field>

						<!-- Address -->
						<Field>
							<FieldLabel>{m.customers_address()}</FieldLabel>
							<Input bind:value={$form.address} placeholder={m.customers_address_placeholder()} />
							<FieldError errors={$errors.address?.map((e) => ({ message: e }))} />
						</Field>

						<!-- City -->
						<Field>
							<FieldLabel>{m.customers_city()}</FieldLabel>
							<Input bind:value={$form.city} placeholder={m.customers_city_placeholder()} />
							<FieldError errors={$errors.city?.map((e) => ({ message: e }))} />
						</Field>

						<!-- State + Zip -->
						<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<Field>
								<FieldLabel>{m.customers_state()}</FieldLabel>
								<Input bind:value={$form.state} placeholder={m.customers_state_placeholder()} />
								<FieldError errors={$errors.state?.map((e) => ({ message: e }))} />
							</Field>
							<Field>
								<FieldLabel>{m.customers_zip()}</FieldLabel>
								<Input bind:value={$form.zipCode} placeholder={m.customers_zip_placeholder()} />
								<FieldError errors={$errors.zipCode?.map((e) => ({ message: e }))} />
							</Field>
						</div>
					</FieldGroup>

					<!-- Extra fields -->
					{#if extraFields.size > 0}
						<Separator class="my-5" />
						<FieldGroup>
							{#if extraFields.has('phone')}
								<Field>
									<FieldLabel>{m.customers_additional_phone()}</FieldLabel>
									<Input
										bind:value={$form.additionalPhone}
										placeholder={m.customers_phone_placeholder()}
									/>
									<FieldError errors={$errors.additionalPhone?.map((e) => ({ message: e }))} />
								</Field>
							{/if}
							{#if extraFields.has('email')}
								<Field>
									<FieldLabel>{m.customers_additional_email()}</FieldLabel>
									<Input
										bind:value={$form.additionalEmail}
										type="email"
										placeholder={m.customers_email_placeholder()}
									/>
									<FieldError errors={$errors.additionalEmail?.map((e) => ({ message: e }))} />
								</Field>
							{/if}
							{#if extraFields.has('website')}
								<Field>
									<FieldLabel>{m.customers_field_website()}</FieldLabel>
									<Input bind:value={$form.website} placeholder="https://example.com" />
								</Field>
							{/if}
							{#if extraFields.has('instagram')}
								<Field>
									<FieldLabel>Instagram</FieldLabel>
									<Input bind:value={$form.instagram} placeholder="@username" />
								</Field>
							{/if}
							{#if extraFields.has('facebook')}
								<Field>
									<FieldLabel>Facebook</FieldLabel>
									<Input
										bind:value={$form.facebook}
										placeholder={m.customers_profile_url_placeholder()}
									/>
								</Field>
							{/if}
							{#if extraFields.has('x')}
								<Field>
									<FieldLabel>X</FieldLabel>
									<Input bind:value={$form.x} placeholder="@username" />
								</Field>
							{/if}
							{#if extraFields.has('youtube')}
								<Field>
									<FieldLabel>YouTube</FieldLabel>
									<Input
										bind:value={$form.youtube}
										placeholder={m.customers_channel_url_placeholder()}
									/>
								</Field>
							{/if}
							{#if extraFields.has('linkedin')}
								<Field>
									<FieldLabel>LinkedIn</FieldLabel>
									<Input
										bind:value={$form.linkedin}
										placeholder={m.customers_profile_url_placeholder()}
									/>
								</Field>
							{/if}
						</FieldGroup>
					{/if}
				</div>

				<!-- Footer -->
				<div
					class="sticky bottom-0 flex flex-wrap items-center gap-y-2 border-t bg-popover px-4 py-3 sm:px-6"
				>
					{#if onImport}
						<Button
							variant="ghost"
							size="sm"
							type="button"
							aria-label={m.customers_import_short()}
							class="gap-1.5 text-muted-foreground"
							onclick={onImport}
						>
							<IconFileImport class="size-4" />
							<span class="hidden sm:inline">{m.customers_import_short()}</span>
						</Button>
					{/if}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button
									variant="ghost"
									size="sm"
									type="button"
									class="gap-1.5 text-muted-foreground"
									{...props}
								>
									<Plus class="size-4" />
									{m.common_add()}
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="start" class="w-44">
							{#each ADD_ITEMS as item (item.key)}
								{#if !extraFields.has(item.key)}
									<DropdownMenu.Item
										class="cursor-pointer gap-2"
										onclick={() => addField(item.key)}
									>
										<item.icon class="size-4" />
										{item.label}
									</DropdownMenu.Item>
								{/if}
							{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
					<div class="ml-auto flex items-center gap-2">
						<Button
							variant="ghost"
							size="sm"
							type="button"
							onclick={() => {
								open = false; // Set directly, so onOpenChange doesn't run
								resetForm();
							}}
						>
							{m.common_cancel()}
						</Button>
						<Button size="sm" type="submit" disabled={isSaving}>
							{isSaving ? m.common_saving() : m.common_save()}
						</Button>
					</div>
				</div>
			</form>
		</div>
	</Dialog.Content>
</Dialog.Root>
