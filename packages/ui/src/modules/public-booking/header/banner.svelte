<script lang="ts">
	import { bannerOrDefault } from '$lib/brand/default-business-images';
	import type { PublicBusiness } from '../types';

	let { business }: { business: PublicBusiness } = $props();
</script>

<!-- Banner aligned with the page content; the logo lives in the business info card. -->
<div class="mx-auto w-full max-w-5xl px-4 pt-6 lg:px-6">
	<div class="h-48 w-full overflow-hidden rounded-2xl border bg-muted sm:h-56 lg:h-64">
		<img
			src={bannerOrDefault(business.brandDetail.bannerImageUrl)}
			alt="{business.name} banner"
			class="size-full object-cover"
		/>
	</div>
</div>
