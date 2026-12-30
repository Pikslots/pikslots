<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import MailCheck from '@tabler/icons-svelte/icons/mail-check';
	import { createMutation } from '@tanstack/svelte-query';
	import type { AxiosError } from 'axios';
	import { requestReviewLinkMutationOptions } from '../../api/review/public.reviews';

	let { open = $bindable(), businessSlug }: { open: boolean; businessSlug: string } = $props();

	let email = $state('');
	let sentTo = $state<string | null>(null);

	const requestLink = createMutation(() => ({
		...requestReviewLinkMutationOptions(),
		onSuccess: (_data, variables) => {
			sentTo = variables.email;
		}
	}));

	// 429: the caller, or this booking page, has asked for too many links this hour
	const tooManyAttempts = $derived(
		(requestLink.error as AxiosError | null)?.response?.status === 429
	);

	$effect(() => {
		if (!open) {
			sentTo = null;
			requestLink.reset();
		}
	});

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const value = email.trim();
		if (!value || requestLink.isPending) return;
		requestLink.mutate({ businessSlug, email: value });
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-sm">
		{#if sentTo}
			<div class="flex flex-col items-center gap-3 py-4 text-center">
				<MailCheck size={32} class="text-primary" />
				<Dialog.Title class="text-base font-semibold">
					{m.public_write_review_sent_title()}
				</Dialog.Title>
				<Dialog.Description class="text-sm text-muted-foreground">
					{m.public_write_review_sent_description({ email: sentTo })}
				</Dialog.Description>
			</div>
		{:else}
			<Dialog.Header>
				<Dialog.Title>{m.public_write_review()}</Dialog.Title>
				<Dialog.Description class="text-sm">
					{m.public_write_review_description()}
				</Dialog.Description>
			</Dialog.Header>
			<form class="flex flex-col gap-4" onsubmit={submit}>
				<div class="flex flex-col gap-1.5">
					<Label for="review-email">{m.public_write_review_email()}</Label>
					<Input id="review-email" type="email" autocomplete="email" required bind:value={email} />
				</div>
				{#if requestLink.isError}
					<p class="text-sm text-destructive" role="alert">
						{tooManyAttempts ? m.public_too_many_attempts() : m.public_write_review_failed()}
					</p>
				{/if}
				<Button type="submit" disabled={requestLink.isPending || !email.trim()}>
					{requestLink.isPending ? m.common_loading() : m.public_write_review_send()}
				</Button>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
