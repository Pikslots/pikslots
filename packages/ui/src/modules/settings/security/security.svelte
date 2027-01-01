<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import ChangePassword from './change-password.svelte';
</script>

<div class="flex flex-col">
	<!-- Page header -->
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
		<h1 class="text-base font-semibold">{m.security_title()}</h1>
	</div>

	<div class="flex w-full max-w-3xl flex-col gap-6 px-4 py-4 sm:px-6">
		<ChangePassword />

		<Separator />

		<!-- Two-factor authentication: not built yet (#164), so it offers nothing to switch on -->
		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-0.5">
				<span class="text-xs font-semibold">{m.security_2fa()}</span>
				<span class="text-xs text-muted-foreground">
					{m.security_2fa_description()}
				</span>
			</div>

			<Button variant="outline" class="w-fit rounded-full text-xs" disabled>
				{m.common_coming_soon()}
			</Button>
		</div>
	</div>
</div>
