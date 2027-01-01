<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';

	interface Props {
		open: boolean;
		title: string;
		description: string;
		closeLabel?: string;
		/** An optional second button, e.g. to go where the problem can be fixed. */
		actionLabel?: string;
		onAction?: () => void;
	}

	let {
		open = $bindable(),
		title,
		description,
		closeLabel = m.common_got_it(),
		actionLabel,
		onAction
	}: Props = $props();

	function close() {
		open = false;
	}

	function act() {
		close();
		onAction?.();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-sm">
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold">{title}</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">{description}</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer class="flex justify-end gap-2">
			{#if actionLabel && onAction}
				<Button variant="outline" size="sm" onclick={close}>{closeLabel}</Button>
				<Button size="sm" onclick={act}>{actionLabel}</Button>
			{:else}
				<Button size="sm" onclick={close}>{closeLabel}</Button>
			{/if}
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
