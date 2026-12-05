<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';
	import DeviceTablet from '@tabler/icons-svelte/icons/device-tablet';
	import DeviceDesktop from '@tabler/icons-svelte/icons/device-desktop';
	import ExternalLink from '@tabler/icons-svelte/icons/external-link';
	import { bookingPageUrl, tenantHostSuffix, tenantProtocol } from '$utils/tenant-host';
	import type { BusinessModel } from '../../../api/business/models/business-model';
	import BookingPageSvg from './booking-page-svg.svelte';
	import {
		bannerOrDefault,
		galleryOrDefault,
		logoOrDefault
	} from '$lib/brand/default-business-images';
	import {
		businessToPreview,
		type BookingPreviewData,
		type PreviewDevice
	} from './booking-preview.types';

	let {
		business,
		draft = {}
	}: {
		/** Saved business; null while loading. */
		business: BusinessModel | null;
		/** Unsaved form values that override the saved business in the preview. */
		draft?: Partial<BookingPreviewData>;
	} = $props();

	let previewDevice = $state<PreviewDevice>('tablet');

	const merged = $derived<BookingPreviewData>({ ...businessToPreview(business), ...draft });
	// Mirrors the public page, which falls back to the Pikslots default images
	const data = $derived<BookingPreviewData>({
		...merged,
		bannerUrl: bannerOrDefault(merged.bannerUrl),
		logoUrl: logoOrDefault(merged.logoUrl),
		galleryUrls: galleryOrDefault(merged.galleryUrls)
	});

	const protocol = tenantProtocol();
	// Includes window's port, so resolved after mount to keep SSR and hydration in sync.
	let hostSuffix = $state('');
	$effect(() => {
		hostSuffix = tenantHostSuffix();
	});

	// Opens the saved slug: an unsaved one in the draft has no live page yet.
	function openBookingPage() {
		if (!business?.slug) return;
		window.open(bookingPageUrl(business.slug), '_blank', 'noopener,noreferrer');
	}
</script>

<!-- On lg the panel is a fixed 80% of the viewport height; sticky so it stays in view while the form scrolls; the SVG scrolls inside. -->
<div data-testid="booking-preview">
	<div class="flex flex-col gap-3 lg:sticky lg:top-4 lg:h-[80svh]">
		<div class="flex items-center justify-between">
			<span class="text-xs font-medium">Preview</span>
			<div class="flex items-center gap-1">
				<Button
					variant={previewDevice === 'tablet' ? 'secondary' : 'ghost'}
					size="icon-sm"
					aria-label="Tablet preview"
					onclick={() => (previewDevice = 'tablet')}
				>
					<DeviceTablet size={16} />
				</Button>
				<Button
					variant={previewDevice === 'desktop' ? 'secondary' : 'ghost'}
					size="icon-sm"
					aria-label="Desktop preview"
					onclick={() => (previewDevice = 'desktop')}
				>
					<DeviceDesktop size={16} />
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label="Open booking page"
					title="Open booking page"
					disabled={!business?.slug}
					onclick={openBookingPage}
					data-testid="open-booking-page"
				>
					<ExternalLink size={16} />
				</Button>
			</div>
		</div>

		<Card.Root class="min-h-0 flex-1 gap-0 overflow-hidden py-0">
			<div class="border-b px-4 py-2">
				<div
					class="flex min-w-0 items-center rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground"
					data-testid="booking-preview-url"
				>
					<span>{protocol}://</span>
					{#if business === null}
						<Skeleton class="mx-1 h-3 w-24 rounded" />
					{:else}
						<span class="truncate font-medium text-foreground">{data.slug || 'your-slug'}</span>
					{/if}
					<span class="shrink-0">{hostSuffix}</span>
				</div>
			</div>
			<Card.Content
				class="flex max-h-[32rem] min-h-0 flex-1 [scrollbar-width:none] items-start justify-center overflow-y-auto bg-muted/40 p-4 lg:max-h-none [&::-webkit-scrollbar]:hidden"
				data-testid="booking-preview-scroll"
			>
				{#if business === null}
					<Skeleton class="h-96 w-full rounded-lg" />
				{:else}
					<div
						class="w-full overflow-hidden rounded-lg border shadow-sm transition-[max-width] duration-300 {previewDevice ===
						'tablet'
							? 'max-w-md'
							: 'max-w-full'}"
					>
						<BookingPageSvg {data} device={previewDevice} />
					</div>
				{/if}
			</Card.Content>
		</Card.Root>
	</div>
</div>
