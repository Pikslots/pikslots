<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import type { TeamMemberUnavailableReason } from '@pikslots/shared';

	// Asks before booking a time the team member is off. Staff may book it; it shouldn't happen unnoticed.
	let {
		open = $bindable(false),
		reasons,
		onConfirm
	}: {
		open: boolean;
		reasons: TeamMemberUnavailableReason[];
		onConfirm: () => void;
	} = $props();

	const messages: Record<TeamMemberUnavailableReason, () => string> = {
		outside_working_hours: m.bookings_unavailable_outside_working_hours,
		break: m.bookings_unavailable_break,
		time_off: m.bookings_unavailable_time_off
	};
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-sm">
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold">{m.bookings_unavailable_title()}</Dialog.Title>
			<Dialog.Description class="flex flex-col gap-1 text-xs text-muted-foreground">
				{#each reasons as reason (reason)}
					<span>{messages[reason]()}</span>
				{/each}
			</Dialog.Description>
		</Dialog.Header>
		<Dialog.Footer class="flex justify-end gap-2">
			<Button variant="outline" size="sm" onclick={() => (open = false)}>
				{m.common_cancel()}
			</Button>
			<Button size="sm" onclick={onConfirm}>
				{m.bookings_unavailable_confirm()}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
