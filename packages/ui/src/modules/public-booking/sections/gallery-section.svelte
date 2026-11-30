<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import type { PublicGalleryPhoto } from '../types';

	let { photos, onShowAllPhotos }: { photos: PublicGalleryPhoto; onShowAllPhotos: () => void } =
		$props();

	const preview = $derived(photos.slice(0, 6));
</script>

{#if photos.length > 0}
	<div class="flex flex-col gap-4 py-2">
		<div class="flex items-center justify-between gap-4">
			<h2 class="text-lg font-bold">Gallery</h2>
			<Button
				variant="outline"
				size="sm"
				class="rounded-full bg-background text-foreground"
				onclick={onShowAllPhotos}
			>
				Show all photos
			</Button>
		</div>

		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
			{#each preview as photo, index (index)}
				<button
					type="button"
					onclick={onShowAllPhotos}
					class="aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl bg-muted bg-cover bg-center transition-opacity hover:opacity-90"
					style={photo ? `background-image: url("${photo}")` : undefined}
					aria-label={photo ?? 'GalleryImage'}
				></button>
			{/each}
		</div>
	</div>
{/if}
