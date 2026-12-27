<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import ChevronRight from '@tabler/icons-svelte/icons/chevron-right';
	import Users from '@tabler/icons-svelte/icons/users';
	import type { PublicBusiness, PublicTeamMember } from '../../types';

	let {
		teamMembers,
		business,
		label,
		unavailable = false,
		onSelect
	}: {
		teamMembers: PublicTeamMember[];
		business: PublicBusiness;
		label: string;
		unavailable?: boolean;
		onSelect: (member: PublicTeamMember | null) => void;
	} = $props();

	function initials(member: PublicTeamMember): string {
		return `${member.name.firstName[0] ?? ''}${member.name.lastName[0] ?? ''}`.toUpperCase();
	}
</script>

<div class="flex flex-col gap-4">
	<h2 class="text-lg font-semibold">
		{label ? m.public_select_custom({ label }) : m.public_select_member()}
	</h2>
	{#if unavailable}
		<div class="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-500">
			{m.public_unavailable()}
		</div>
	{:else if teamMembers.length === 0}
		<div class="flex flex-col items-center justify-center gap-2 py-16 text-center">
			<p class="text-xl font-medium text-muted-foreground">{m.public_no_member_for_service()}</p>
			<p class="text-xs text-muted-foreground/80">{m.public_choose_other_service()}</p>
		</div>
	{:else}
		<div class="flex flex-col gap-2">
			{#if business.bookingSetup.bypassTeamMemberSelection}
				<button
					type="button"
					onclick={() => onSelect(null)}
					class="flex cursor-pointer items-center gap-3 border p-3 text-left hover:bg-muted/50"
				>
					<div class="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
						<Users size={16} class="text-muted-foreground" />
					</div>
					<span class="text-sm font-medium">{m.public_any_member()}</span>
					<ChevronRight size={16} class="ml-auto shrink-0 text-muted-foreground" />
				</button>
			{/if}
			{#each teamMembers as member (member.id)}
				<button
					type="button"
					onclick={() => onSelect(member)}
					class="flex cursor-pointer items-center gap-3 border p-3 text-left hover:bg-muted/50"
				>
					<Avatar.Root>
						{#if member.avatarUrl}
							<Avatar.Image
								src={member.avatarUrl}
								alt="{member.name.firstName} {member.name.lastName}"
							/>
						{/if}
						<Avatar.Fallback>{initials(member)}</Avatar.Fallback>
					</Avatar.Root>
					<span class="text-sm font-medium">{member.name.firstName} {member.name.lastName}</span>
					<ChevronRight size={16} class="ml-auto shrink-0 text-muted-foreground" />
				</button>
			{/each}
		</div>
	{/if}
</div>
