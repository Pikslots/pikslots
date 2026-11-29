<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
</script>

<div class="flex flex-col gap-4">
	<h2 class="text-lg font-bold">Reviews</h2>

	<div class="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
		<p class="text-sm text-muted-foreground">
			Be the first to review us and share insights about your experience.
		</p>
		<Button variant="outline" disabled class="shrink-0">Write a review</Button>
	</div>
</div>
