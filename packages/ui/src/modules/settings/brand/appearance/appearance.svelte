<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import Photo from '@tabler/icons-svelte/icons/photo';
	import Sun from '@tabler/icons-svelte/icons/sun';
	import Moon from '@tabler/icons-svelte/icons/moon';
	import DeviceDesktop2 from '@tabler/icons-svelte/icons/device-desktop';
	import type { BrandButtonShape, BrandTheme } from '@pikslots/shared';
	import { businessStore } from '../../../core/store/business.svelte';
	import BrandCompletionBadge from '../brand-completion-badge.svelte';
	import BookingPagePreview from '../preview/booking-page-preview.svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import { updateBusinessAppearance } from '../../../api/business/update.business.appearance.mutation';
	import type {
		BusinessUpdateAppearanceInput,
		BusinessUpdateAppearanceResult
	} from '../../../api/business/models/business-model';
	import type { BaseErrorResponse } from '@pikslots/shared';
	import type { AxiosError } from 'axios';
	import { toast } from 'svelte-sonner';
	import UpdateGalleryPhotosDialog from '../dialogs/update-gallery-photos-dialog.svelte';
	import CustomBrandColorDialog from '../dialogs/custom-brand-color-dialog.svelte';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import { uploadAvatarMutationOptions } from '../../../api/s3/upload.avatar.mutation';
	import { UpdateGalleryImagesMutationOptions } from '../../../api/business/update.gallery.images.mutation';
	import type { PikslotErrorResponse } from '../../../api/common/common-models';

	const brandColors = [
		{ value: '#111111', label: m.brand_color_black() },
		{ value: '#c0392b', label: m.brand_color_red() },
		{ value: '#e67e22', label: m.brand_color_orange() },
		{ value: '#f1c40f', label: m.brand_color_yellow() },
		{ value: '#8e44ad', label: m.brand_color_purple() },
		{ value: '#2980b9', label: m.brand_color_blue() },
		{ value: '#b5a17a', label: m.brand_color_tan() },
		{ value: '#95a5a6', label: m.brand_color_gray() },
		{ value: '#16a085', label: m.brand_color_teal() },
		{ value: '#27ae60', label: m.brand_color_green() },
		{ value: '#1a1a1a', label: m.brand_color_charcoal() }
	];

	const business = $derived(businessStore.selectedBusiness);

	let selectedColor = $state('#1a1a1a');
	let selectedShape = $state<BrandButtonShape>('pill');
	let selectedTheme = $state<BrandTheme>('system');
	let gallaryPhotosUrls = $state<string[]>([]);
	let galleryPhotosFile = $state<File[]>([]);
	let isGalleryDialogOpen = $state<boolean>(false);
	let galleryTempUrls = $state<string[]>([]);
	let isCustomColorDialogOpen = $state<boolean>(false);

	const isCustomColor = $derived(
		!brandColors.some((c) => c.value.toLowerCase() === selectedColor.toLowerCase())
	);

	$effect(() => {
		if (business) {
			selectedColor = business.brandAppearanceDetails.brandColor;
			selectedShape = business.brandAppearanceDetails.brandButtonShape;
			selectedTheme = business.brandAppearanceDetails.theme;
			gallaryPhotosUrls = [...business.brandAppearanceDetails.gallaryPhotosUrls];
		}
	});

	const isDirty = $derived(
		!!business &&
			(selectedColor !== business.brandAppearanceDetails.brandColor ||
				selectedShape !== business.brandAppearanceDetails.brandButtonShape ||
				selectedTheme !== business.brandAppearanceDetails.theme ||
				galleryPhotosFile.length > 0 ||
				JSON.stringify(gallaryPhotosUrls) !==
					JSON.stringify(business.brandAppearanceDetails.gallaryPhotosUrls))
	);

	let galleryPhotosError = $derived(galleryPhotosFile.length > 10);

	function removePhoto(url: string) {
		const tempIndex = galleryTempUrls.indexOf(url);

		if (tempIndex !== -1) {
			URL.revokeObjectURL(url);

			galleryTempUrls = galleryTempUrls.filter((u) => u !== url);

			galleryPhotosFile = galleryPhotosFile.filter((_, index) => index !== tempIndex);

			return;
		}

		gallaryPhotosUrls = gallaryPhotosUrls.filter((u) => u !== url);
	}
	// ________mutations_________________
	const uploadS3Mutations = createMutation(uploadAvatarMutationOptions);
	const updateGalleryPhotos = createMutation(UpdateGalleryImagesMutationOptions);
	const updateMutation = createMutation<
		BusinessUpdateAppearanceResult,
		AxiosError<BaseErrorResponse>,
		BusinessUpdateAppearanceInput
	>(() => ({
		mutationFn: updateBusinessAppearance
	}));

	const isSaving = $derived(
		updateMutation.isPending || uploadS3Mutations.isPending || updateGalleryPhotos.isPending
	);
	const galleryUrls = $derived([...gallaryPhotosUrls, ...galleryTempUrls]);

	$effect(() => {
		if (updateMutation.data) {
			businessStore.setSelectedBusiness(updateMutation.data);
			toast.success(m.brand_appearance_saved());
		}
		if (updateMutation.isError) {
			toast.error(updateMutation.error?.response?.data?.message ?? m.common_save_failed());
		}
	});

	async function handleSave() {
		try {
			if (!business) return;
			if (galleryPhotosFile.length > 10) {
				toast.error(m.brand_gallery_max());
				return;
			}
			let photoKey = '';
			let galleryPhotosKeys = [...gallaryPhotosUrls];

			if (galleryPhotosFile.length > 0) {
				for (let i = 0; i < galleryPhotosFile.length; i++) {
					photoKey = await uploadS3Mutations.mutateAsync({
						businessId: business.id,
						purpose: 'gallery_photo',
						file: galleryPhotosFile[i]
					});
					galleryPhotosKeys = [...galleryPhotosKeys, photoKey];
				}
			}

			await updateGalleryPhotos.mutateAsync({
				businessId: business.id,
				galleryPhotosKeys
			});

			await updateMutation.mutateAsync({
				id: business.id,
				brandColor: selectedColor,
				brandButtonShape: selectedShape,
				theme: selectedTheme,
				gallaryPhotosUrls: galleryPhotosKeys
			});

			galleryTempUrls.forEach((url) => URL.revokeObjectURL(url));
			galleryTempUrls = [];
			galleryPhotosFile = [];
		} catch (error) {
			const axiosError = error as AxiosError<PikslotErrorResponse>;

			toast.error(axiosError.response?.data?.message ?? m.common_save_failed());
		}
	}
</script>

<!-- Gallery Dialog -->
<UpdateGalleryPhotosDialog
	bind:open={isGalleryDialogOpen}
	bind:galleryTempUrls
	bind:galleryPhotosUrls={gallaryPhotosUrls}
	bind:galleryPhotosFile
/>

<!-- Custom Color Dialog -->
<CustomBrandColorDialog bind:open={isCustomColorDialogOpen} bind:color={selectedColor} />

<!-- Page header -->
<div class="border-b px-4 lg:px-6">
	<div class="flex items-center justify-between py-3">
		<div class="flex items-center gap-3">
			<h1 class="text-sm font-semibold">{m.settings_your_brand()}</h1>
			<BrandCompletionBadge {business} />
		</div>
		<Button size="sm" onclick={handleSave} disabled={!isDirty || isSaving || galleryPhotosError}>
			{updateMutation.isPending ? m.common_saving() : m.common_save()}
		</Button>
	</div>
</div>

<!-- Two column layout -->
<div class="grid flex-1 grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-2 lg:px-6">
	<!-- Left: Form -->
	<div class="flex flex-col gap-8">
		<section class="flex flex-col gap-1">
			<h2 class="text-xs font-semibold">{m.brand_appearance_title()}</h2>
			<p class="text-xs text-muted-foreground">
				{m.brand_appearance_hint()}
			</p>
		</section>

		<!-- Brand color -->
		<section class="flex flex-col gap-3">
			<h3 class="text-xs font-medium">{m.brand_color()}</h3>
			{#if business === null}
				<div class="flex flex-wrap gap-2">
					{#each Array(12) as _, i (i)}
						<Skeleton class="size-8 rounded-full" />
					{/each}
				</div>
			{:else}
				<div class="flex flex-wrap gap-2">
					{#each brandColors as color (color.value)}
						<button
							type="button"
							onclick={() => (selectedColor = color.value)}
							title={color.label}
							class="relative size-8 rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
							style="background-color: {color.value};"
						>
							{#if selectedColor === color.value}
								<span
									class="absolute inset-0 flex items-center justify-center rounded-full ring-2 ring-foreground ring-offset-2"
								>
									<svg
										class="size-3.5 text-white drop-shadow"
										viewBox="0 0 12 12"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
									>
										<path d="M2 6l3 3 5-5" />
									</svg>
								</span>
							{/if}
						</button>
					{/each}

					<!-- Custom color -->
					<button
						type="button"
						onclick={() => (isCustomColorDialogOpen = true)}
						title={isCustomColor
							? m.brand_color_custom_value({ color: selectedColor.toUpperCase() })
							: m.brand_color_custom()}
						aria-label={m.brand_color_choose_custom()}
						class="relative flex size-8 items-center justify-center rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none
							{isCustomColor ? '' : 'border border-dashed border-muted-foreground text-muted-foreground'}"
						style={isCustomColor
							? `background-color: ${selectedColor};`
							: 'background: conic-gradient(from 0deg, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444);'}
					>
						{#if isCustomColor}
							<span
								class="absolute inset-0 flex items-center justify-center rounded-full ring-2 ring-foreground ring-offset-2"
							>
								<svg
									class="size-3.5 text-white drop-shadow"
									viewBox="0 0 12 12"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<path d="M2 6l3 3 5-5" />
								</svg>
							</span>
						{:else}
							<span class="flex size-5 items-center justify-center rounded-full bg-background">
								<Plus size={12} />
							</span>
						{/if}
					</button>
				</div>
			{/if}
		</section>

		<!-- Button shape -->
		<section class="flex flex-col gap-3">
			<h3 class="text-xs font-medium">{m.brand_button_shape()}</h3>
			{#if business === null}
				<div class="grid grid-cols-3 gap-3">
					{#each Array(3) as _, i (i)}
						<Skeleton class="h-24 rounded-lg" />
					{/each}
				</div>
			{:else}
				<div class="grid grid-cols-3 gap-3">
					{#each [{ value: 'pill' as BrandButtonShape, label: m.brand_shape_pill() }, { value: 'rounded' as BrandButtonShape, label: m.brand_shape_rounded() }, { value: 'rectangle' as BrandButtonShape, label: m.brand_shape_rectangle() }] as shape (shape.value)}
						<button
							type="button"
							onclick={() => (selectedShape = shape.value)}
							class="relative flex flex-col items-center gap-3 rounded-lg border p-4 text-xs transition-colors hover:bg-accent
								{selectedShape === shape.value ? 'border-foreground bg-accent/30' : 'border-border'}"
						>
							<span
								class="absolute top-3 left-3 flex size-4 items-center justify-center rounded-full border-2
									{selectedShape === shape.value ? 'border-foreground' : 'border-muted-foreground'}"
							>
								{#if selectedShape === shape.value}
									<span class="size-2 rounded-full bg-foreground"></span>
								{/if}
							</span>
							<div class="mt-3 flex items-center justify-center">
								{#if shape.value === 'pill'}
									<div class="h-6 w-16 rounded-full border-2 border-current"></div>
								{:else if shape.value === 'rounded'}
									<div class="h-6 w-16 rounded-md border-2 border-current"></div>
								{:else}
									<div class="h-6 w-16 rounded-none border-2 border-current"></div>
								{/if}
							</div>
							<span class="font-medium">{shape.label}</span>
						</button>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Theme -->
		<section class="flex flex-col gap-3">
			<h3 class="text-xs font-medium">{m.brand_theme()}</h3>
			{#if business === null}
				<div class="grid grid-cols-3 gap-3">
					{#each Array(3) as _, i (i)}
						<Skeleton class="h-24 rounded-lg" />
					{/each}
				</div>
			{:else}
				<div class="grid grid-cols-3 gap-3">
					{#each [{ value: 'system' as BrandTheme, label: m.brand_theme_system() }, { value: 'light' as BrandTheme, label: m.brand_theme_light() }, { value: 'dark' as BrandTheme, label: m.brand_theme_dark() }] as theme (theme.value)}
						<button
							type="button"
							onclick={() => (selectedTheme = theme.value)}
							class="relative flex flex-col items-center gap-3 rounded-lg border p-4 text-xs transition-colors hover:bg-accent
								{selectedTheme === theme.value ? 'border-foreground bg-accent/30' : 'border-border'}"
						>
							<span
								class="absolute top-3 left-3 flex size-4 items-center justify-center rounded-full border-2
									{selectedTheme === theme.value ? 'border-foreground' : 'border-muted-foreground'}"
							>
								{#if selectedTheme === theme.value}
									<span class="size-2 rounded-full bg-foreground"></span>
								{/if}
							</span>
							<div class="mt-3 flex items-center justify-center text-foreground">
								{#if theme.value === 'system'}
									<DeviceDesktop2 size={22} />
								{:else if theme.value === 'light'}
									<Sun size={22} />
								{:else}
									<Moon size={22} />
								{/if}
							</div>
							<span class="font-medium">{theme.label}</span>
						</button>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Gallery -->
		<section class="flex flex-col gap-3">
			<h3 class="text-xs font-medium">{m.brand_gallery()}</h3>
			{#if business === null}
				<Skeleton class="min-h-40 rounded-lg" />
			{:else if galleryUrls.length > 0}
				<div class="grid grid-cols-5 gap-2 rounded-lg border p-2">
					{#each galleryUrls as url, i (i)}
						<div class="group relative aspect-square overflow-hidden rounded-md">
							<img src={url} alt={m.brand_gallery()} class="h-full w-full object-cover" />

							<button
								type="button"
								onclick={() => removePhoto(url)}
								class="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100"
								aria-label={m.brand_remove_photo()}
							>
								<svg
									viewBox="0 0 12 12"
									class="size-3"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
								>
									<path d="M2 2l8 8M10 2l-8 8" />
								</svg>
							</button>
						</div>
					{/each}
				</div>
			{:else}
				<div
					class="flex min-h-40 flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30"
				>
					<Button variant="outline" size="sm" onclick={() => (isGalleryDialogOpen = true)}>
						<Photo size={14} />
						{m.brand_upload_photos()}
					</Button>
				</div>
			{/if}
			<button
				class="inline-flex cursor-pointer items-center justify-center self-center bg-transparent text-sm text-emerald-900 underline"
				onclick={() => (isGalleryDialogOpen = true)}
			>
				{m.brand_see_all_photos()}
			</button>
			{#if galleryPhotosError}
				<p class="text-center text-xs text-muted-foreground">
					{m.brand_gallery_limits()}
				</p>
			{/if}
		</section>
	</div>

	<!-- Right: Preview -->
	<BookingPagePreview
		{business}
		draft={{
			brandColor: selectedColor,
			buttonShape: selectedShape,
			theme: selectedTheme,
			galleryUrls
		}}
	/>
</div>
