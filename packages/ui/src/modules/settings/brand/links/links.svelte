<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import BrandTiktok from '@tabler/icons-svelte/icons/brand-tiktok';
	import BrandX from '@tabler/icons-svelte/icons/brand-x';
	import BrandYoutube from '@tabler/icons-svelte/icons/brand-youtube';
	import BrandLinkedin from '@tabler/icons-svelte/icons/brand-linkedin';
	import Link from '@tabler/icons-svelte/icons/link';
	import type { Icon } from '@tabler/icons-svelte';
	import { businessStore } from '../../../core/store/business.svelte';
	import BrandCompletionBadge from '../brand-completion-badge.svelte';
	import BookingPagePreview from '../preview/booking-page-preview.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessLinks } from '../../../api/business/update.business.links.mutation';
	import type {
		BusinessUpdateLinksInput,
		BusinessUpdateLinksResult
	} from '../../../api/business/models/business-model';
	import { isEmptyOrExternalUrl, type BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';

	type LinkType = 'tiktok' | 'x' | 'youtube' | 'linkedin' | 'custom';

	const LINK_OPTIONS: { type: LinkType; label: string; icon: Icon }[] = [
		{ type: 'tiktok', label: 'TikTok', icon: BrandTiktok },
		{ type: 'x', label: 'X', icon: BrandX },
		{ type: 'youtube', label: 'YouTube', icon: BrandYoutube },
		{ type: 'linkedin', label: 'LinkedIn', icon: BrandLinkedin },
		{ type: 'custom', label: m.brand_custom_link(), icon: Link }
	];

	const business = $derived(businessStore.selectedBusiness);

	let website = $state('');
	let instagram = $state('');
	let facebook = $state('');
	let tiktok = $state('');
	let x = $state('');
	let youtube = $state('');
	let linkedin = $state('');
	let extraLinks = $state<{ type: LinkType; label: string; icon: Icon; value: string }[]>([]);

	$effect(() => {
		if (business) {
			website = business.businessLinks.Website ?? '';
			instagram = business.businessLinks.Instagram ?? '';
			facebook = business.businessLinks.Facebook ?? '';
			tiktok = business.businessLinks.Tiktok ?? '';
			x = business.businessLinks.X ?? '';
			youtube = business.businessLinks.Youtube ?? '';
			linkedin = business.businessLinks.LinkedIn ?? '';
			// Populate extra links for non-empty optional platforms
			const extras: typeof extraLinks = [];
			if (tiktok)
				extras.push({ type: 'tiktok', label: 'TikTok', icon: BrandTiktok, value: tiktok });
			if (x) extras.push({ type: 'x', label: 'X', icon: BrandX, value: x });
			if (youtube)
				extras.push({ type: 'youtube', label: 'YouTube', icon: BrandYoutube, value: youtube });
			if (linkedin)
				extras.push({ type: 'linkedin', label: 'LinkedIn', icon: BrandLinkedin, value: linkedin });
			extraLinks = extras;
		}
	});

	const isDirty = $derived(
		!!business &&
			(website !== (business.businessLinks.Website ?? '') ||
				instagram !== (business.businessLinks.Instagram ?? '') ||
				facebook !== (business.businessLinks.Facebook ?? '') ||
				extraLinks.some((l) => {
					if (l.type === 'tiktok') return l.value !== (business.businessLinks.Tiktok ?? '');
					if (l.type === 'x') return l.value !== (business.businessLinks.X ?? '');
					if (l.type === 'youtube') return l.value !== (business.businessLinks.Youtube ?? '');
					if (l.type === 'linkedin') return l.value !== (business.businessLinks.LinkedIn ?? '');
					return false;
				}))
	);

	const allLinksValid = $derived(
		[website, instagram, facebook, ...extraLinks.map((l) => l.value)].every(isEmptyOrExternalUrl)
	);

	const updateMutation = createMutation<
		BusinessUpdateLinksResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateLinksInput
	>(() => ({
		mutationFn: updateBusinessLinks
	}));

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.brand_links_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	function getExtraValue(type: LinkType): string {
		return extraLinks.find((l) => l.type === type)?.value ?? '';
	}

	function handleSave() {
		if (!business) return;
		updateMutation.mutate({
			id: business.id,
			Website: website,
			Instagram: instagram,
			Facebook: facebook,
			Tiktok: getExtraValue('tiktok'),
			X: getExtraValue('x'),
			Youtube: getExtraValue('youtube'),
			LinkedIn: getExtraValue('linkedin')
		});
	}

	function handleCancel() {
		if (!business) return;
		website = business.businessLinks.Website ?? '';
		instagram = business.businessLinks.Instagram ?? '';
		facebook = business.businessLinks.Facebook ?? '';
		tiktok = business.businessLinks.Tiktok ?? '';
		x = business.businessLinks.X ?? '';
		youtube = business.businessLinks.Youtube ?? '';
		linkedin = business.businessLinks.LinkedIn ?? '';
		const extras: typeof extraLinks = [];
		if (tiktok) extras.push({ type: 'tiktok', label: 'TikTok', icon: BrandTiktok, value: tiktok });
		if (x) extras.push({ type: 'x', label: 'X', icon: BrandX, value: x });
		if (youtube)
			extras.push({ type: 'youtube', label: 'YouTube', icon: BrandYoutube, value: youtube });
		if (linkedin)
			extras.push({ type: 'linkedin', label: 'LinkedIn', icon: BrandLinkedin, value: linkedin });
		extraLinks = extras;
	}

	function addLink(option: (typeof LINK_OPTIONS)[number]) {
		if (extraLinks.some((l) => l.type === option.type)) return;
		extraLinks = [...extraLinks, { ...option, value: '' }];
	}
</script>

<!-- Page header -->
<div class="border-b px-4 lg:px-6">
	<div class="flex items-center justify-between py-3">
		<div class="flex items-center gap-3">
			<h1 class="text-sm font-semibold">{m.settings_your_brand()}</h1>
			<BrandCompletionBadge {business} />
		</div>
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				onclick={handleCancel}
				disabled={!isDirty || updateMutation.isPending}
			>
				{m.common_cancel()}
			</Button>
			<Button
				size="sm"
				onclick={handleSave}
				disabled={!isDirty || !allLinksValid || updateMutation.isPending}
			>
				{updateMutation.isPending ? m.common_saving() : m.common_save()}
			</Button>
		</div>
	</div>
</div>

<!-- Two column layout -->
<div class="grid flex-1 grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-2 lg:px-6">
	<!-- Left: Form -->
	<div class="flex flex-col gap-8">
		<section class="flex flex-col gap-5">
			<div class="flex flex-col gap-1">
				<h2 class="text-xs font-semibold">{m.brand_links_title()}</h2>
				<p class="text-xs text-muted-foreground">
					{m.brand_links_hint()}
				</p>
			</div>

			<div class="flex flex-col gap-2">
				<Label for="website">{m.customers_field_website()}</Label>
				<Input
					id="website"
					type="url"
					bind:value={website}
					placeholder=""
					aria-invalid={!isEmptyOrExternalUrl(website)}
				/>
				{#if !isEmptyOrExternalUrl(website)}
					<p class="text-xs text-destructive">{m.common_validation_link()}</p>
				{/if}
			</div>

			<div class="flex flex-col gap-2">
				<Label for="instagram">Instagram</Label>
				<Input
					id="instagram"
					type="url"
					bind:value={instagram}
					placeholder=""
					aria-invalid={!isEmptyOrExternalUrl(instagram)}
				/>
				{#if !isEmptyOrExternalUrl(instagram)}
					<p class="text-xs text-destructive">{m.common_validation_link()}</p>
				{/if}
			</div>

			<div class="flex flex-col gap-2">
				<Label for="facebook">Facebook</Label>
				<Input
					id="facebook"
					type="url"
					bind:value={facebook}
					placeholder=""
					aria-invalid={!isEmptyOrExternalUrl(facebook)}
				/>
				{#if !isEmptyOrExternalUrl(facebook)}
					<p class="text-xs text-destructive">{m.common_validation_link()}</p>
				{/if}
			</div>

			{#each extraLinks as link (link.type)}
				<div class="flex flex-col gap-2">
					<Label class="flex items-center gap-1.5">
						<link.icon size={13} class="text-muted-foreground" />
						{link.label}
					</Label>
					<Input
						type="url"
						bind:value={link.value}
						placeholder=""
						aria-invalid={!isEmptyOrExternalUrl(link.value)}
					/>
					{#if !isEmptyOrExternalUrl(link.value)}
						<p class="text-xs text-destructive">{m.common_validation_link()}</p>
					{/if}
				</div>
			{/each}

			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="sm"
							class="w-fit gap-1.5 px-0 text-muted-foreground hover:text-foreground"
						>
							<Plus size={14} />
							{m.brand_add_more()}
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start" class="w-44">
					{#each LINK_OPTIONS.filter((o) => !extraLinks.some((l) => l.type === o.type)) as option (option.type)}
						<DropdownMenu.Item class="flex items-center gap-2" onclick={() => addLink(option)}>
							<option.icon size={15} class="text-muted-foreground" />
							{option.label}
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</section>
	</div>

	<!-- Right: Preview -->
	<BookingPagePreview
		{business}
		draft={{
			links: [
				{ label: m.customers_field_website(), url: website },
				{ label: 'Instagram', url: instagram },
				{ label: 'Facebook', url: facebook },
				...extraLinks.map((l) => ({ label: l.label, url: l.value }))
			].filter((l) => !!l.url)
		}}
	/>
</div>
