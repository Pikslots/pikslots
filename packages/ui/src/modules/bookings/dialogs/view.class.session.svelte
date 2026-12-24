<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { ConfirmDialog } from '$lib/components/ui/confirm-dialog/index.js';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import {
		CalendarDays,
		Clock,
		Copy,
		EllipsisVertical,
		Info,
		LoaderCircle,
		MessageSquare,
		Pencil,
		Trash2,
		UserRound,
		UsersRound,
		Video,
		Wallet
	} from '@lucide/svelte';
	import { m } from '$lib/paraglide/messages';
	import { formatInTimeZone } from '$lib/i18n/locale';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import { formatCost, formatDuration } from '$utils/format-time-duration';
	import { LABEL_COLORS, labelText } from '../components/labels';
	import type { ClassSessionFormInitial } from '../components/class-session-form.svelte';
	import { getClassSessionByIdQueryOptions } from '../../api/class-session/class.session.queries';
	import {
		deleteClassSessionMutationOptions,
		invalidateClassSessions
	} from '../../api/class-session/class.session.mutations';
	import { getUsersInsideBusinessQueryOptions } from '../../api/user/get.users.inside.business.query';
	import EditClassSessionDialog from './edit.class.session.svelte';
	import CustomFieldAnswers from '../components/custom-field-answers.svelte';
	import PaymentPanel from '../../payments/components/payment-panel.svelte';
	import { SvelteSet } from 'svelte/reactivity';

	let {
		open = $bindable(false),
		classSessionId,
		onDuplicate
	}: {
		open: boolean;
		classSessionId: string | null;
		/** Opens the create dialog prefilled with this session. */
		onDuplicate?: (initial: ClassSessionFormInitial) => void;
	} = $props();

	let editDialogOpen = $state(false);
	let confirmDeleteOpen = $state(false);
	// Guests whose payment panel is open; each one is fetched only when opened
	const paymentOpen = new SvelteSet<string>();

	const businessId = $derived(businessStore.selectedBusiness?.id ?? '');
	const timezone = $derived(businessStore.selectedBusiness?.locationDetails?.timeZone || 'UTC');
	const currency = $derived(businessStore.selectedBusiness?.locationDetails?.currency ?? '');
	const role = $derived(authStore.getPayloadData()?.role);
	// Mirrors ClassSession.canDeleteClassSession; the API enforces it
	const canDelete = $derived(
		role === 'Platform Owner' || role === 'Business Owner' || role === 'Admin'
	);

	const sessionQuery = createQuery(() =>
		getClassSessionByIdQueryOptions(classSessionId ?? '', open || editDialogOpen)
	);
	const session = $derived(sessionQuery.data ?? null);

	const usersQuery = createQuery(() =>
		getUsersInsideBusinessQueryOptions(businessId, !!businessId)
	);
	const provider = $derived(usersQuery.data?.find((u) => u.id === session?.userId));
	const providerName = $derived(
		provider ? `${provider.name.firstName} ${provider.name.lastName}` : m.bookings_host_unknown()
	);

	const queryClient = useQueryClient();
	const deleteMutation = createMutation(deleteClassSessionMutationOptions);

	$effect(() => {
		if (deleteMutation.isSuccess) {
			invalidateClassSessions(queryClient);
			toast.success(m.class_sessions_deleted());
			confirmDeleteOpen = false;
			open = false;
			deleteMutation.reset();
		}

		if (deleteMutation.isError) {
			toast.error(
				deleteMutation.error?.response?.data?.message ?? m.class_sessions_delete_failed()
			);
			deleteMutation.reset();
		}
	});

	function duplicate() {
		if (!session || !onDuplicate) return;
		open = false;
		onDuplicate({
			classId: session.classId,
			title: session.title,
			colorCode: session.colorCode,
			userId: session.userId,
			startTime: session.startTime,
			cost: session.cost,
			durationInMins: session.durationInMins,
			seats: session.seats,
			guests: [],
			notes: session.notes,
			videoLink: session.videoLink
		});
	}

	const formatDate = (iso: string) =>
		formatInTimeZone(iso, timezone, { weekday: 'short', day: 'numeric', month: 'short' }, 'en-GB');
	const formatTime = (iso: string) =>
		formatInTimeZone(iso, timezone, { hour: 'numeric', minute: '2-digit' });
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="flex max-h-[92svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
		{#if session}
			<div class="h-1.5 shrink-0" style="background-color: {session.colorCode}"></div>
			<Dialog.Header class="gap-2 border-b px-5 pt-4 pr-12 pb-4">
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-xs font-medium text-muted-foreground">{m.class_sessions_kind()}</span>
					{#if session.label}
						<span
							class="inline-flex items-center gap-1.5 border px-1.5 py-0.5 text-[11px] font-medium"
							style="border-color: {LABEL_COLORS[session.label] ?? 'var(--border)'}"
						>
							<span
								class="size-1.5 rounded-full"
								style="background-color: {LABEL_COLORS[session.label] ?? 'var(--primary)'}"
							></span>
							<span class="max-w-28 truncate">{labelText(session.label)}</span>
						</span>
					{/if}
				</div>
				<Dialog.Title class="text-lg leading-tight font-semibold">{session.title}</Dialog.Title>
				<Dialog.Description class="flex items-center gap-1.5 text-sm text-muted-foreground">
					<CalendarDays class="size-3.5 shrink-0" />
					{formatDate(session.startTime)} · {formatTime(session.startTime)} – {formatTime(
						session.endTime
					)}
				</Dialog.Description>
			</Dialog.Header>

			<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
				<div class="grid grid-cols-3 gap-3">
					<div class="border bg-muted/30 px-3 py-2.5">
						<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
							<Clock class="size-3.5" />
							{m.bookings_duration()}
						</p>
						<p class="mt-1 text-sm font-semibold tabular-nums">
							{formatDuration(session.durationInMins)}
						</p>
					</div>
					<div class="border bg-muted/30 px-3 py-2.5">
						<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
							<Wallet class="size-3.5" />
							{m.bookings_price()}
						</p>
						<p class="mt-1 text-sm font-semibold tabular-nums">
							{formatCost(session.cost / 100, currency)}
						</p>
					</div>
					<div class="border bg-muted/30 px-3 py-2.5">
						<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
							<UsersRound class="size-3.5" />
							{m.services_seats()}
						</p>
						<p class="mt-1 text-sm font-semibold tabular-nums">
							{session.guestCount}/{session.seats}
						</p>
					</div>
				</div>

				<dl class="mt-4 divide-y">
					<div class="flex items-start gap-3 py-3">
						<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
							<UsersRound class="size-3.5" />
							{m.class_sessions_guests()}
						</dt>
						<dd class="flex min-w-0 flex-col gap-1.5">
							{#each session.guests as guest (guest.customerId)}
								<span class="flex items-start gap-2">
									<span
										class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:bg-primary/30 dark:text-chart-1"
									>
										{guest.firstName[0]?.toUpperCase()}
									</span>
									<span class="min-w-0">
										<span class="block truncate text-sm">{guest.firstName} {guest.lastName}</span>
										{#if guest.email}
											<span class="block truncate text-xs text-muted-foreground">{guest.email}</span
											>
										{/if}
										{#if guest.bookingRef}
											<span
												class="block truncate font-mono text-[11px] text-muted-foreground"
												title={m.class_sessions_booking_ref({ ref: guest.bookingRef })}
												>{guest.bookingRef}</span
											>
										{/if}
										<button
											type="button"
											class="mt-1 block cursor-pointer text-xs text-primary hover:underline"
											aria-expanded={paymentOpen.has(guest.customerId)}
											onclick={() =>
												paymentOpen.has(guest.customerId)
													? paymentOpen.delete(guest.customerId)
													: paymentOpen.add(guest.customerId)}
										>
											{m.payments_panel_title()}
										</button>
										{#if paymentOpen.has(guest.customerId)}
											<div class="mt-1.5">
												<PaymentPanel
													{businessId}
													timeZone={timezone}
													target={{
														kind: 'class_seat',
														classSessionId: session.id,
														customerId: guest.customerId
													}}
												/>
											</div>
										{/if}
										{#if guest.customFieldAnswers?.length}
											<details class="mt-1">
												<summary
													class="cursor-pointer text-xs text-primary select-none hover:underline"
												>
													{m.bookings_form_answers()}
												</summary>
												<CustomFieldAnswers
													answers={guest.customFieldAnswers}
													class="mt-1.5 border-l pl-3"
												/>
											</details>
										{/if}
									</span>
								</span>
							{:else}
								<span class="text-sm text-muted-foreground">{m.class_sessions_no_guests()}</span>
							{/each}
						</dd>
					</div>
					<div class="flex items-center gap-3 py-3">
						<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
							<UserRound class="size-3.5" />
							{m.bookings_with()}
						</dt>
						<dd class="flex min-w-0 items-center gap-2">
							<Avatar.Root class="size-6 text-[10px]">
								<Avatar.Fallback class="bg-primary text-[10px] text-primary-foreground">
									{providerName[0]}
								</Avatar.Fallback>
							</Avatar.Root>
							<span class="truncate text-sm">{providerName}</span>
						</dd>
					</div>
					{#if session.videoLink}
						<div class="flex items-center gap-3 py-3">
							<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<Video class="size-3.5" />
								{m.class_sessions_video_link()}
							</dt>
							<dd class="min-w-0">
								<!-- eslint-disable svelte/no-navigation-without-resolve -- external video link, not an app route -->
								<a
									href={session.videoLink}
									target="_blank"
									rel="noopener noreferrer"
									class="block truncate text-sm text-primary hover:underline"
								>
									{session.videoLink}
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							</dd>
						</div>
					{/if}
					<div class="flex items-start gap-3 py-3">
						<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
							<Info class="size-3.5" />
							{m.class_sessions_reference()}
						</dt>
						<dd class="min-w-0 text-sm">{session.sessionRef}</dd>
					</div>
					{#if session.notes}
						<div class="flex items-start gap-3 py-3">
							<dt class="flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
								<MessageSquare class="size-3.5" />
								{m.bookings_notes()}
							</dt>
							<dd class="min-w-0 text-sm whitespace-pre-line">{session.notes}</dd>
						</div>
					{/if}
				</dl>
			</div>

			<div class="flex items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="icon" aria-label={m.class_sessions_more()}>
								<EllipsisVertical />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start" class="w-40">
						{#if onDuplicate}
							<DropdownMenu.Item class="cursor-pointer gap-2" onclick={duplicate}>
								<Copy class="size-3.5" />
								{m.common_duplicate()}
							</DropdownMenu.Item>
						{/if}
						{#if canDelete}
							<DropdownMenu.Item
								class="cursor-pointer gap-2 text-destructive"
								onclick={() => (confirmDeleteOpen = true)}
							>
								<Trash2 class="size-3.5" />
								{m.common_delete()}
							</DropdownMenu.Item>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
				<Button
					onclick={() => {
						open = false;
						editDialogOpen = true;
					}}
				>
					<Pencil />
					{m.common_edit()}
				</Button>
			</div>
		{:else}
			<div class="flex items-center justify-center py-16">
				<LoaderCircle class="size-5 animate-spin text-muted-foreground" />
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<ConfirmDialog
	bind:open={confirmDeleteOpen}
	title={m.class_sessions_delete_title()}
	description={m.class_sessions_delete_description()}
	loading={deleteMutation.isPending}
	onConfirm={() => session && deleteMutation.mutate(session.id)}
/>

<EditClassSessionDialog bind:open={editDialogOpen} {session} />
