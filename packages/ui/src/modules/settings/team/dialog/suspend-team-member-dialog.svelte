<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import type { UserSummary } from '@pikslots/shared';
	import { banUserMutationOptions } from '../../../api/user/ban.user.mutation';

	const MAX_REASON_LENGTH = 500;

	let {
		open = $bindable(false),
		user,
		businessId
	}: {
		open: boolean;
		user: UserSummary;
		businessId: string;
	} = $props();

	const queryClient = useQueryClient();

	let reason = $state('');

	const fullName = $derived(`${user.name.firstName} ${user.name.lastName}`);

	const banMutation = createMutation(() => ({
		...banUserMutationOptions(),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: ['users-inside-business', businessId] });
			toast.success(`${fullName} has been suspended`);
			open = false;
		},
		onError: (error) => {
			toast.error(error.response?.data?.message ?? 'Failed to suspend team member');
		}
	}));

	$effect(() => {
		if (!open) reason = '';
	});

	function handleSuspend() {
		const trimmed = reason.trim();
		banMutation.mutate({ userId: user.id, ...(trimmed ? { reason: trimmed } : {}) });
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="max-w-sm"
		showCloseButton={false}
		interactOutsideBehavior={banMutation.isPending ? 'ignore' : 'close'}
		escapeKeydownBehavior={banMutation.isPending ? 'ignore' : 'close'}
	>
		<Dialog.Header>
			<Dialog.Title class="text-sm font-semibold">Suspend {fullName}?</Dialog.Title>
			<Dialog.Description class="text-xs text-muted-foreground">
				They will be signed out of every device straight away and won't be able to log in again.
			</Dialog.Description>
		</Dialog.Header>

		<div class="flex flex-col gap-1.5">
			<Label for="suspend-reason" class="text-xs">
				Reason <span class="font-normal text-muted-foreground">(optional)</span>
			</Label>
			<Textarea
				id="suspend-reason"
				bind:value={reason}
				maxlength={MAX_REASON_LENGTH}
				placeholder="e.g. Repeated no-shows"
				class="min-h-20 text-xs"
				disabled={banMutation.isPending}
			/>
		</div>

		<Dialog.Footer class="flex justify-end gap-2">
			<Button
				variant="outline"
				size="sm"
				onclick={() => (open = false)}
				disabled={banMutation.isPending}
			>
				Cancel
			</Button>
			<Button
				variant="destructive"
				size="sm"
				onclick={handleSuspend}
				disabled={banMutation.isPending}
			>
				{banMutation.isPending ? 'Suspending...' : 'Suspend'}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
