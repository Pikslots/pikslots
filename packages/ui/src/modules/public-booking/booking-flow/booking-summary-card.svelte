<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { intlLocale } from '$lib/i18n/locale';
	import * as Card from '$lib/components/ui/card/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import Calendar from '@tabler/icons-svelte/icons/calendar';
	import Clock from '@tabler/icons-svelte/icons/clock';
	import Hourglass from '@tabler/icons-svelte/icons/hourglass';
	import { formatCost, formatDuration } from '../utils/format';
	import type { PublicBusiness, PublicService, PublicSlot, PublicTeamMember } from '../types';

	let {
		business,
		service,
		timeSlot: slot,
		teamMember
	}: {
		business: PublicBusiness;
		service: PublicService;
		timeSlot: PublicSlot;
		teamMember: PublicTeamMember;
	} = $props();

	const timeZone = $derived(business.locationDetails.timeZone);
	const brandColor = $derived(business.brandApperanceDetails.brandColor);
	const showPrices = $derived(business.bookingCustomization.showServiceAndClassPrices);
	const showDuration = $derived(business.bookingCustomization.showServiceAndClassDuration);

	const formattedDate = $derived(
		new Intl.DateTimeFormat(intlLocale(), {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			year: 'numeric',
			timeZone
		}).format(new Date(slot.startTime))
	);

	const formattedTime = $derived.by(() => {
		const fmt = new Intl.DateTimeFormat(intlLocale(), {
			hour: 'numeric',
			minute: '2-digit',
			hour12: business.bookingCustomization.timeFormat === '12 hours',
			timeZone
		});
		return `${fmt.format(new Date(slot.startTime))} – ${fmt.format(new Date(slot.endTime))}`;
	});

	const memberName = $derived(`${teamMember.name.firstName} ${teamMember.name.lastName}`);
	const memberInitials = $derived(
		`${teamMember.name.firstName[0] ?? ''}${teamMember.name.lastName[0] ?? ''}`.toUpperCase()
	);
	const serviceInitial = $derived(service.title.trim()[0]?.toUpperCase() ?? '');
</script>

<Card.Root class="gap-0 overflow-hidden py-0">
	<div class="h-1.5 w-full" style="background-color: {brandColor}"></div>

	<Card.Header class="gap-1 pt-5 pb-4">
		<Card.Description class="text-xs font-medium tracking-wide uppercase">
			{m.public_booking_summary()}
		</Card.Description>
		<Card.Title class="text-base">{m.public_review_appointment()}</Card.Title>
	</Card.Header>

	<Card.Content class="flex flex-col gap-4 pb-5">
		<!-- Service -->
		<div class="flex items-start gap-3">
			<Avatar.Root class="size-11 rounded-lg">
				{#if service.serviceAvatar}
					<Avatar.Image src={service.serviceAvatar} alt={service.title} class="object-cover" />
				{/if}
				<Avatar.Fallback
					class="rounded-lg font-semibold text-white"
					style="background-color: {service.colorCode || brandColor}"
				>
					{serviceInitial}
				</Avatar.Fallback>
			</Avatar.Root>
			<div class="flex min-w-0 flex-1 flex-col gap-1.5">
				<span class="text-sm leading-tight font-semibold">{service.title}</span>
				{#if showDuration || showPrices}
					<div class="flex flex-wrap items-center gap-1.5">
						{#if showDuration}
							<Badge variant="secondary" class="gap-1 font-normal">
								<Hourglass class="size-3" />
								{formatDuration(service.durationInMins)}
							</Badge>
						{/if}
						{#if showPrices}
							<Badge variant="outline" class="font-medium">
								{formatCost(service.cost / 100, business.locationDetails.currency)}
							</Badge>
						{/if}
					</div>
				{/if}
			</div>
		</div>

		<Separator />

		<!-- Date & time -->
		<div class="flex flex-col gap-3">
			<div class="flex items-center gap-3">
				<div
					class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
				>
					<Calendar class="size-4" />
				</div>
				<div class="flex min-w-0 flex-col">
					<span class="text-xs text-muted-foreground">{m.public_date()}</span>
					<span class="text-sm font-medium">{formattedDate}</span>
				</div>
			</div>
			<div class="flex items-center gap-3">
				<div
					class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
				>
					<Clock class="size-4" />
				</div>
				<div class="flex min-w-0 flex-col">
					<span class="text-xs text-muted-foreground">{m.public_time()}</span>
					<span class="text-sm font-medium">{formattedTime}</span>
				</div>
			</div>
		</div>

		<Separator />

		<!-- Team member -->
		<div class="flex items-center gap-3">
			<Avatar.Root class="size-9">
				{#if teamMember.avatarUrl}
					<Avatar.Image src={teamMember.avatarUrl} alt={memberName} />
				{/if}
				<Avatar.Fallback class="text-xs">{memberInitials}</Avatar.Fallback>
			</Avatar.Root>
			<div class="flex min-w-0 flex-col">
				<span class="text-xs text-muted-foreground">
					{business.bookingLabelOverrides.teamMember
						? m.public_with_custom({ label: business.bookingLabelOverrides.teamMember })
						: m.public_with_member()}
				</span>
				<span class="truncate text-sm font-medium">{memberName}</span>
			</div>
		</div>
	</Card.Content>

	<Card.Footer class="border-t bg-muted/40 py-3 text-xs text-muted-foreground">
		{m.public_times_shown_in({ zone: timeZone })}
	</Card.Footer>
</Card.Root>
