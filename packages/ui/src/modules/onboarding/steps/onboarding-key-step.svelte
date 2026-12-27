<script lang="ts">
	import { createMutation } from '@tanstack/svelte-query';
	import { ArrowRight, KeyRound, LoaderCircle } from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { Field, FieldError, FieldGroup, FieldLabel } from '$lib/components/ui/field/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { verifyOnboardingKeyMutationOptions } from '../../api/onboarding/verify.onboarding.key.mutation';

	let { onVerified }: { onVerified: (onboardingKey: string) => void } = $props();

	let onboardingKey = $state('');
	let error = $state<string | null>(null);

	const verifyMutation = createMutation(verifyOnboardingKeyMutationOptions);

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const key = onboardingKey.trim();
		if (!key) {
			error = m.onboarding_key_required();
			return;
		}

		error = null;
		verifyMutation.mutate(
			{ onboardingKey: key },
			{
				onSuccess: () => onVerified(key),
				onError: (cause) => {
					error =
						cause.response?.status === 403
							? m.onboarding_key_invalid()
							: (cause.response?.data?.message ?? m.onboarding_failed());
				}
			}
		);
	}
</script>

<!-- The API prints the key when it starts on an empty database, so only whoever runs the server can set it up -->
<form onsubmit={handleSubmit} class="flex flex-col gap-6" novalidate>
	<FieldGroup class="gap-5">
		<Field>
			<FieldLabel for="onboarding_key">{m.onboarding_key_label()}</FieldLabel>
			<InputGroup.Root>
				<InputGroup.Addon><KeyRound /></InputGroup.Addon>
				<InputGroup.Input
					id="onboarding_key"
					name="onboarding_key"
					bind:value={onboardingKey}
					placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
					autocomplete="off"
					autocapitalize="characters"
					spellcheck={false}
					class="font-mono tracking-wider"
				/>
			</InputGroup.Root>
			<p class="text-xs text-muted-foreground">{m.onboarding_key_hint()}</p>
			<FieldError errors={error ? [{ message: error }] : undefined} />
		</Field>

		<Field class="pt-2">
			<Button type="submit" size="lg" class="w-full" disabled={verifyMutation.isPending}>
				{#if verifyMutation.isPending}
					<LoaderCircle class="animate-spin" />
					{m.onboarding_key_checking()}
				{:else}
					{m.onboarding_key_continue()}
					<ArrowRight />
				{/if}
			</Button>
		</Field>
	</FieldGroup>
</form>
