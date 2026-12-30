<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { roleLabel } from '$lib/i18n/roles';
	import { intlLocale } from '$lib/i18n/locale';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import Trash from '@tabler/icons-svelte/icons/trash';
	import DeviceDesktop from '@tabler/icons-svelte/icons/device-desktop';
	import World from '@tabler/icons-svelte/icons/world';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import axios from 'axios';
	import { toast } from 'svelte-sonner';
	import { getSessionsByUserQueryOptions } from '../../../api/session/get.sessions.by.user.query';
	import { deleteSessionMutationOptions } from '../../../api/session/delete.session.mutation';

	let { userId }: { userId: string } = $props();

	const queryClient = useQueryClient();

	const sessionsQuery = createQuery(() => getSessionsByUserQueryOptions(userId));
	const deleteMut = createMutation(() => deleteSessionMutationOptions());

	const sessions = $derived(sessionsQuery.data ?? []);

	// The API answers 401 for a member whose role is not below the viewer's own
	const notAllowed = $derived(
		axios.isAxiosError(sessionsQuery.error) && sessionsQuery.error.response?.status === 401
	);

	function formatDate(value: string): string {
		return new Date(value).toLocaleString(intlLocale(), {
			dateStyle: 'medium',
			timeStyle: 'short'
		});
	}

	async function removeSession(sessionId: string) {
		try {
			await deleteMut.mutateAsync(sessionId);
			await queryClient.invalidateQueries({ queryKey: ['sessions', 'user', userId] });
			toast.success(m.sessions_removed());
		} catch {
			toast.error(m.sessions_remove_failed());
		}
	}
</script>

<div class="flex w-full max-w-3xl flex-col gap-3 px-4 py-4 sm:px-6">
	{#if sessionsQuery.isPending}
		<p class="text-xs text-muted-foreground">{m.common_loading()}</p>
	{:else if notAllowed}
		<p class="text-xs text-muted-foreground">{m.sessions_not_allowed()}</p>
	{:else if sessionsQuery.isError}
		<p class="text-xs text-destructive">{m.sessions_load_failed()}</p>
	{:else if sessions.length === 0}
		<p class="text-xs text-muted-foreground">{m.sessions_none()}</p>
	{:else}
		<div class="flex flex-col divide-y divide-border/90">
			{#each sessions as session (session.id)}
				<div class="flex items-center gap-4 py-3">
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<div class="flex items-center gap-2">
							<DeviceDesktop size={14} class="text-muted-foreground" />
							<span class="text-xs font-medium">{session.os} · {session.browser}</span>
							{#if session.isExpired}
								<Badge variant="outline" class="text-xs text-muted-foreground"
									>{m.sessions_expired()}</Badge
								>
							{:else}
								<Badge variant="secondary" class="text-xs">{m.sessions_active()}</Badge>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
							<span class="flex items-center gap-1">
								<World size={12} />
								{session.country}
							</span>
							<span>{m.team_session_role({ role: roleLabel(session.role) })}</span>
							<span>{m.team_session_id({ id: session.id })}</span>
						</div>

						<div class="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
							<span>{m.team_session_issued({ date: formatDate(session.issuedAt) })}</span>
							<span>{m.team_session_expires({ date: formatDate(session.expiresAt) })}</span>
						</div>
					</div>

					{#if !session.isCurrent}
						<Button
							variant="ghost"
							size="icon-sm"
							class="shrink-0 text-muted-foreground hover:text-destructive"
							disabled={deleteMut.isPending}
							onclick={() => removeSession(session.id)}
						>
							<Trash size={14} />
						</Button>
					{:else}
						<span class="shrink-0 text-xs text-muted-foreground">{m.sessions_current()}</span>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>
