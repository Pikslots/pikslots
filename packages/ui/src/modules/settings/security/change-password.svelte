<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as InputGroup from '$lib/components/ui/input-group/index.js';
	import { FieldGroup, Field, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Eye, EyeOff } from '@lucide/svelte';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import { createMutation } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { changePasswordMutationOptions } from '../../api/user/change.password.mutation';
	import { ChangePasswordFormSchema } from './validations/schema';

	const changePasswordMutation = createMutation(changePasswordMutationOptions);

	let currentPasswordWrong = $state(false); // kept apart from the form's own errors, which it rewrites after each submit
	let showCurrentPassword = $state(false);

	const { form, errors, enhance, reset } = superForm(
		{ currentPassword: '', newPassword: '', retypeNewPassword: '' },
		{
			validators: zod(ChangePasswordFormSchema),
			SPA: true,
			resetForm: false,
			// Not onUpdate: superForm writes the submitted values back after it, which would undo the reset below
			onUpdated({ form }) {
				if (!form.valid || changePasswordMutation.isPending) return;
				currentPasswordWrong = false;
				changePasswordMutation.mutate(
					{ currentPassword: form.data.currentPassword, newPassword: form.data.newPassword },
					{
						onSuccess: () => {
							reset();
							showCurrentPassword = false;
							toast.success(m.security_password_changed());
						},
						onError: (error) => {
							// The form has already checked the new password, so a 400 is about the current one
							if (error.response?.status === 400) {
								currentPasswordWrong = true;
								return;
							}
							toast.error(
								error.response?.status === 429
									? m.security_too_many_attempts()
									: m.security_change_password_failed()
							);
						}
					}
				);
			}
		}
	);

	const currentPasswordErrors = $derived(
		currentPasswordWrong ? [m.security_current_password_wrong()] : $errors.currentPassword
	);
</script>

<form class="flex flex-col gap-3" use:enhance>
	<div class="flex flex-col gap-0.5">
		<h2 class="text-xs font-semibold">{m.security_change_password()}</h2>
		<p class="text-xs text-muted-foreground">{m.forgot_new_password_description()}</p>
	</div>

	<FieldGroup class="max-w-sm gap-4">
		<Field>
			<FieldLabel for="current-password">{m.security_current_password()}</FieldLabel>
			<InputGroup.Root>
				<InputGroup.Input
					id="current-password"
					type={showCurrentPassword ? 'text' : 'password'}
					autocomplete="current-password"
					aria-invalid={!!currentPasswordErrors}
					oninput={() => (currentPasswordWrong = false)}
					bind:value={$form.currentPassword}
				/>
				<InputGroup.Addon align="inline-end">
					<InputGroup.Button
						size="icon-xs"
						aria-label={showCurrentPassword ? m.common_hide_password() : m.common_show_password()}
						onclick={() => (showCurrentPassword = !showCurrentPassword)}
					>
						{#if showCurrentPassword}<EyeOff />{:else}<Eye />{/if}
					</InputGroup.Button>
				</InputGroup.Addon>
			</InputGroup.Root>
			<FieldError errors={currentPasswordErrors?.map((e) => ({ message: e }))} />
		</Field>

		<Field>
			<FieldLabel for="new-password">{m.auth_new_password()}</FieldLabel>
			<Input
				id="new-password"
				type="password"
				autocomplete="new-password"
				aria-invalid={!!$errors.newPassword}
				bind:value={$form.newPassword}
			/>
			<FieldError errors={$errors.newPassword?.map((e) => ({ message: e }))} />
		</Field>

		<Field>
			<FieldLabel for="retype-new-password">{m.auth_confirm_new_password()}</FieldLabel>
			<Input
				id="retype-new-password"
				type="password"
				autocomplete="new-password"
				aria-invalid={!!$errors.retypeNewPassword}
				bind:value={$form.retypeNewPassword}
			/>
			<FieldError errors={$errors.retypeNewPassword?.map((e) => ({ message: e }))} />
		</Field>
	</FieldGroup>

	<Button type="submit" size="sm" class="w-fit" disabled={changePasswordMutation.isPending}>
		{changePasswordMutation.isPending ? m.common_saving() : m.security_change_password()}
	</Button>
</form>
