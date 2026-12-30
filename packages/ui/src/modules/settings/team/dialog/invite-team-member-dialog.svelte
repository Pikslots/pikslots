<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Sheet from '$lib/components/ui/sheet/index.js';
	import * as Select from '$lib/components/ui/select/index.js';
	import { Field, FieldGroup, FieldLabel, FieldError } from '$lib/components/ui/field/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import type { UserRole } from '@pikslots/shared';
	import { toast } from 'svelte-sonner';
	import { superForm } from 'sveltekit-superforms';
	import { zod4 as zod } from 'sveltekit-superforms/adapters';
	import z from 'zod';
	import { businessStore } from '$stores/business.svelte';
	import { inviteUserMutationOptions } from '../../../api/user/invite.user.mutation';

	const ROLES = [
		'Platform Owner',
		'Business Owner',
		'Admin',
		'Enhanced',
		'Standard',
		'No Access'
	] as const satisfies UserRole[];

	const ROLE_LABELS: Record<UserRole, string> = {
		'Platform Owner': m.role_platform_owner(),
		'Business Owner': m.role_business_owner(),
		Admin: m.role_admin(),
		Enhanced: m.role_enhanced(),
		Standard: m.role_standard(),
		'No Access': m.role_no_access()
	};

	const InviteTeamMemberSchema = z.object({
		firstName: z.string().min(1, { error: () => m.customers_validation_first_name() }),
		lastName: z.string().min(1, { error: () => m.team_validation_last_name() }),
		username: z.string().min(3, { error: () => m.team_validation_username() }),
		email: z
			.string()
			.min(1, { error: () => m.team_validation_email_required() })
			.email({ error: () => m.team_validation_email() }),
		role: z.enum(ROLES, { error: () => m.team_validation_role() })
	});

	let { open = $bindable(false) }: { open: boolean } = $props();

	const queryClient = useQueryClient();
	const inviteMutation = createMutation(inviteUserMutationOptions);

	const { form, errors, enhance } = superForm(
		{ firstName: '', lastName: '', username: '', email: '', role: '' as UserRole },
		{
			validators: zod(InviteTeamMemberSchema),
			SPA: true,
			resetForm: false,
			onUpdate({ form }) {
				if (form.valid) {
					const business = businessStore.selectedBusiness;
					if (!business) {
						toast.error(m.team_invite_no_business());
						return;
					}
					inviteMutation.mutate({
						username: form.data.username,
						email: form.data.email,
						name: { firstName: form.data.firstName, lastName: form.data.lastName },
						role: form.data.role,
						businessId: business.id
					});
				}
			}
		}
	);

	$effect(() => {
		if (inviteMutation.isSuccess) {
			toast.success(m.team_invited());
			// refresh the team list so the new member shows up straight away
			queryClient.invalidateQueries({
				queryKey: ['users-inside-business', inviteMutation.variables?.businessId]
			});
			open = false;
			resetForm();
		}
		if (inviteMutation.isError) {
			toast.error(inviteMutation.error?.response?.data?.message ?? m.team_invite_failed());
		}
	});

	function resetForm() {
		$form = { firstName: '', lastName: '', username: '', email: '', role: '' as UserRole };
		inviteMutation.reset();
	}
</script>

<Sheet.Root
	bind:open
	onOpenChange={(v) => {
		if (!v) resetForm();
	}}
>
	<Sheet.Content
		side="top"
		class="mx-auto my-12 flex w-full flex-col gap-0 sm:max-w-lg"
		interactOutsideBehavior="ignore"
		escapeKeydownBehavior="ignore"
	>
		<Sheet.Header class="px-6 pt-6">
			<Sheet.Title>{m.team_invite_title()}</Sheet.Title>
			<Sheet.Description>{m.team_invite_description()}</Sheet.Description>
		</Sheet.Header>

		<Separator class="mt-5" />

		<form use:enhance class="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
			<FieldGroup>
				<div class="grid grid-cols-2 gap-4">
					<Field>
						<FieldLabel>{m.customers_first_name()}</FieldLabel>
						<Input bind:value={$form.firstName} placeholder="John" />
						<FieldError errors={$errors.firstName?.map((e) => ({ message: e }))} />
					</Field>
					<Field>
						<FieldLabel>{m.customers_last_name()}</FieldLabel>
						<Input bind:value={$form.lastName} placeholder="Doe" />
						<FieldError errors={$errors.lastName?.map((e) => ({ message: e }))} />
					</Field>
				</div>

				<Field>
					<FieldLabel>{m.team_username()}</FieldLabel>
					<Input bind:value={$form.username} placeholder="john_doe" />
					<FieldError errors={$errors.username?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel>{m.customers_field_email()}</FieldLabel>
					<Input bind:value={$form.email} type="email" placeholder="john@example.com" />
					<FieldError errors={$errors.email?.map((e) => ({ message: e }))} />
				</Field>

				<Field>
					<FieldLabel>{m.team_access()}</FieldLabel>
					<Select.Root type="single" bind:value={$form.role}>
						<Select.Trigger class="w-full">
							{$form.role ? ROLE_LABELS[$form.role] : m.team_select_role()}
						</Select.Trigger>
						<Select.Content>
							{#each ROLES as role (role)}
								<Select.Item value={role}>{ROLE_LABELS[role]}</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
					<FieldError errors={$errors.role?.map((e) => ({ message: e }))} />
				</Field>
			</FieldGroup>

			<div class="border-t px-0 py-4">
				<Button type="submit" class="w-full cursor-pointer" disabled={inviteMutation.isPending}>
					{inviteMutation.isPending ? m.team_inviting() : m.team_send_invite()}
				</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
