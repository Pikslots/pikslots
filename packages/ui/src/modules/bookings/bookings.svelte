<script lang="ts">
	import { Calendar, type EventApi } from '@fullcalendar/core';
	import dayGridPlugin from '@fullcalendar/daygrid';
	import timeGridPlugin from '@fullcalendar/timegrid';
	import listPlugin from '@fullcalendar/list';
	import interactionPlugin from '@fullcalendar/interaction';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import Checkbox from '$lib/components/ui/checkbox/checkbox.svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { getUsersInsideBusinessQueryOptions } from '../api/user/get.users.inside.business.query';
	import { getCustomersByBusinessQueryOptions } from '../api/customer/get.customers.by.business.query';
	import { getCustomerByIdQueryOptions } from '../api/customer/get.customer.by.id.query';
	import { getBookingsByBusinessForUserQueryOptions } from '../api/booking/get.bookings.by.business.for.user.query';
	import { getBookingByIdQueryOptions } from '../api/booking/get.booking.by.id.query';
	import { businessStore } from '$stores/business.svelte';
	import { authStore } from '$stores/auth.svelte';
	import ViewBookingDialog from './dialogs/view.booking.svelte';
	import CreateBookingDialog from './dialogs/create.booking.svelte';
	import ViewClassSessionDialog from './dialogs/view.class.session.svelte';
	import type { ClassSessionFormInitial } from './components/class-session-form.svelte';
	import { getClassSessionsByBusinessQueryOptions } from '../api/class-session/class.session.queries';
	import type { BookingEvent } from './dialogs/view.booking.svelte';
	import { LABEL_COLORS, labelText } from './components/labels';
	import {
		BOOKING_STATUS_COLORS,
		bookingCancelledByText,
		bookingStatusFreesSlot,
		bookingStatusText
	} from './components/statuses';
	import type {
		BookingItemResponse,
		BookingPaymentStatus,
		BookingStatus,
		CustomFieldAnswer
	} from '@pikslots/shared';
	import * as Select from '$lib/components/ui/select/index.js';
	import {
		BOOKING_PAYMENT_STATUSES,
		bookingPaymentStatusColor,
		bookingPaymentStatusLabel
	} from '../payments/payment-format';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { type DateValue, parseDate } from '@internationalized/date';
	import { untrack } from 'svelte';
	import ruLocale from '@fullcalendar/core/locales/ru';
	import { m } from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';
	import { formatInTimeZone } from '$lib/i18n/locale';
	import { roleLabel } from '$lib/i18n/roles';
	import { SvelteSet } from 'svelte/reactivity';

	// ── State ───────────────────────────────────────────────────────────────────

	let calendarEl: HTMLElement | null = null;
	let fullCalendar: Calendar | null = null;

	const jwtPayload = $derived(authStore.getPayloadData());
	// ── user Query ──────────────────────────────────────────────────────────────────

	const usersQuery = createQuery(() => ({
		...getUsersInsideBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id
	}));

	const users = $derived(usersQuery.data ?? []);
	const currentUser = $derived(users.find((u) => u.id === jwtPayload?.userId));
	const currentUserRole = $derived(jwtPayload?.role);
	const teamMembers = $derived(
		currentUserRole !== 'Standard' ? users.filter((u) => u.id !== jwtPayload?.userId) : []
	);

	// ── Multi-user selection ──────────────────────────────────────────────────

	let enabledUserIds: SvelteSet<string> = new SvelteSet();
	let usersInitialized = $state(false);

	$effect(() => {
		if (!usersInitialized && users.length > 0) {
			enabledUserIds.clear();
			for (const u of users) {
				enabledUserIds.add(u.id);
			}
			usersInitialized = true;
		}
	});

	const canToggleTeam = $derived(
		currentUserRole === 'Business Owner' ||
			currentUserRole === 'Admin' ||
			currentUserRole === 'Platform Owner' ||
			currentUserRole === 'Enhanced'
	);

	// helper for find user role
	const getUserRole = (userId: string) => users.find((u) => u.id === userId)?.role ?? '';
	const memberName = (userId: string) => {
		const user = users.find((u) => u.id === userId);
		return user ? `${user.name.firstName} ${user.name.lastName}` : undefined;
	};

	// find business timezone
	const businessTimezone = $derived(
		businessStore.selectedBusiness?.locationDetails.timeZone ||
			Intl.DateTimeFormat().resolvedOptions().timeZone
	);

	// ── Bookings (single bulk fetch, filtered by enabled users) ─────────────────

	// Narrows the calendar to bookings whose online payment is in one state
	let paymentFilter = $state<'all' | BookingPaymentStatus>('all');
	const paymentFilterOptions = $derived<{ value: 'all' | BookingPaymentStatus; label: string }[]>([
		{ value: 'all', label: m.bookings_payment_filter_all() },
		...BOOKING_PAYMENT_STATUSES.map((value) => ({
			value,
			label: bookingPaymentStatusLabel[value]()
		}))
	]);

	let calendarStartDateTime = $state<string>('');
	let calendarEndDateTime = $state<string>('');

	const bookingsQuery = createQuery(() => ({
		...getBookingsByBusinessForUserQueryOptions(
			businessStore.selectedBusiness?.id ?? '',
			jwtPayload?.userId ?? '',
			calendarStartDateTime,
			calendarEndDateTime,
			businessTimezone,
			paymentFilter === 'all' ? undefined : paymentFilter
		),
		enabled:
			!!businessStore.selectedBusiness?.id &&
			!!jwtPayload?.userId &&
			!!calendarStartDateTime &&
			!!calendarEndDateTime
	}));

	const allBookings = $derived(bookingsQuery.data ?? []);

	const bookingData = $derived(
		currentUserRole === 'Standard'
			? allBookings
			: allBookings.filter(
					(booking) => booking.userId !== null && enabledUserIds.has(booking.userId)
				)
	);

	const hasBookings = $derived(bookingData.length > 0);

	// ── Class sessions (same range; Standard users only see the ones they run) ──

	const classSessionsQuery = createQuery(() =>
		getClassSessionsByBusinessQueryOptions(
			businessStore.selectedBusiness?.id ?? '',
			calendarStartDateTime,
			calendarEndDateTime,
			currentUserRole === 'Standard' ? jwtPayload?.userId : undefined
		)
	);

	const classSessionData = $derived(
		(classSessionsQuery.data ?? []).filter(
			(session) => currentUserRole === 'Standard' || enabledUserIds.has(session.userId)
		)
	);

	const classSessionEvents = $derived(
		classSessionData.map((session) => ({
			id: `class-session:${session.id}`,
			title: `${session.title} (${session.guestCount}/${session.seats})`,
			start: new Date(session.startTime),
			end: new Date(session.endTime),
			extendedProps: {
				kind: 'class-session',
				classSessionId: session.id,
				serviceColor: session.colorCode,
				label: session.label ?? undefined
			}
		}))
	);

	// ── Customers Query  ──────────────────────────────────────────────────────────

	const customersQuery = createQuery(() => ({
		...getCustomersByBusinessQueryOptions(businessStore.selectedBusiness?.id ?? ''),
		enabled: !!businessStore.selectedBusiness?.id && hasBookings
	}));

	const customers = $derived(customersQuery.data ?? []);

	// ── Events transformation ────────────────────────────────────────────────────

	const bookingEvents = $derived(
		bookingData.map((booking: BookingItemResponse) => {
			const start = new Date(booking.bookingStartTime);
			const end = new Date(booking.bookingEndTime);
			const currentMember = users.find((user) => user.id === booking.userId);
			const durationMins = (end.getTime() - start.getTime()) / (1000 * 60);
			const customer = customers.find((c) => c.id === booking.customerId);
			return {
				id: booking.id,
				title: booking.serviceSnapshot.title,
				start,
				end,
				extendedProps: {
					durationMins,
					host: currentMember
						? `${currentMember.name.firstName} ${currentMember.name.lastName}`
						: m.bookings_host_unknown(),
					guests: customer
						? [{ name: `${customer.firstName} ${customer.lastName}` }]
						: [{ name: m.bookings_customer() }],
					bookingId: booking.bookingId,
					source: m.bookings_source_web_app(),
					status: booking.status,
					cancelledBy: bookingCancelledByText(booking.cancellation, memberName) || undefined,
					cancelledAt: booking.cancellation ? new Date(booking.cancellation.at) : undefined,
					notes: booking.notes ?? undefined,
					customFieldAnswers: booking.customFieldAnswers,
					paymentStatus: booking.paymentStatus ?? null,
					serviceColor: booking.serviceSnapshot.colorCode || '#0d9488',
					serviceId: booking.serviceId,
					customerId: booking.customerId,
					userId: booking.userId,
					serviceSnapshot: booking.serviceSnapshot
				}
			};
		})
	);

	// ── Dialog state ─────────────────────────────────────────────────────────────

	let dialogOpen = $state(false);
	let selectedBooking = $state<BookingEvent | null>(null);
	let createDialogOpen = $state(false);
	let initialBookingDate = $state<DateValue | undefined>(undefined);
	// Set when arriving from a customer's "Book appointment" button
	let initialCustomerId = $state<string | undefined>(undefined);
	let classSessionDialogOpen = $state(false);
	let selectedClassSessionId = $state<string | null>(null);
	let initialClassSession = $state<ClassSessionFormInitial | null>(null);

	$effect(() => {
		if (!createDialogOpen) initialClassSession = null;
	});

	function duplicateClassSession(initial: ClassSessionFormInitial) {
		initialBookingDate = undefined;
		initialClassSession = initial;
		createDialogOpen = true;
	}

	const initialCustomerQuery = createQuery(() => ({
		...getCustomerByIdQueryOptions(initialCustomerId ?? ''),
		enabled: !!initialCustomerId
	}));

	const initialCustomer = $derived(
		initialCustomerId && initialCustomerQuery.data
			? {
					id: initialCustomerQuery.data.id,
					name: `${initialCustomerQuery.data.firstName} ${initialCustomerQuery.data.lastName}`.trim()
				}
			: undefined
	);

	$effect(() => {
		if (!createDialogOpen) initialCustomerId = undefined;
	});

	// Opens the booking's dialog from its calendar event
	function openBooking(
		id: string,
		title: string,
		start: Date,
		end: Date,
		p: EventApi['extendedProps']
	) {
		selectedBooking = {
			id: id,
			title: title,
			start: start,
			end: end,
			durationMins: p.durationMins,
			host: p.host,
			guests: p.guests,
			bookingId: p.bookingId,
			source: p.source,
			color: p.serviceColor as string,
			status: p.status as BookingStatus,
			cancelledBy: p.cancelledBy as string | undefined,
			cancelledAt: p.cancelledAt as Date | undefined,
			notes: p.notes as string | undefined,
			customFieldAnswers: p.customFieldAnswers as CustomFieldAnswer[] | undefined,
			paymentStatus: (p.paymentStatus as BookingPaymentStatus | null) ?? null,
			serviceId: p.serviceId as string,
			customerId: p.customerId as string,
			userId: p.userId as string,
			serviceSnapshot: p.serviceSnapshot as {
				title: string;
				durationInMins: number;
				cost: number;
				colorCode: string;
			}
		};
		dialogOpen = true;
	}

	// ── Booking opened from a link (`?bookingId=`, as in the team's booking emails) ──

	let linkedBookingId = $state<string | null>(null);

	$effect(() => {
		const id = $page.url.searchParams.get('bookingId');
		if (!id) return;
		linkedBookingId = id;
		goto(resolve('/home/bookings'), { replaceState: true, keepFocus: true });
	});

	const linkedBookingQuery = createQuery(() => ({
		...getBookingByIdQueryOptions(linkedBookingId ?? '', !!linkedBookingId),
		retry: false
	}));

	// Show the booking's day, so the calendar loads the bookings around it
	$effect(() => {
		const linked = linkedBookingQuery.data;
		if (!linked || linked.id !== linkedBookingId) return;
		untrack(() => fullCalendar?.gotoDate(linked.bookingStartTime));
	});

	// A deleted booking, or one of another business, opens nothing
	$effect(() => {
		if (linkedBookingQuery.isError) linkedBookingId = null;
	});

	// Open it once it is on the calendar, with the names of its customer and team member loaded
	$effect(() => {
		if (!linkedBookingId) return;
		if (usersQuery.isPending || customersQuery.isPending) return;
		const event = bookingEvents.find((e) => e.id === linkedBookingId);
		if (!event) return;
		linkedBookingId = null;
		untrack(() => openBooking(event.id, event.title, event.start, event.end, event.extendedProps));
	});

	const allEvents = $derived(
		paymentFilter === 'all' ? [...bookingEvents, ...classSessionEvents] : bookingEvents
	);

	// ── Calendar ─────────────────────────────────────────────────────────────────

	$effect(() => {
		untrack(() => {
			calendarEl = document.getElementById('calendar');
			// A month grid is unreadable at phone width, so phones start on the weekly list
			const isPhone = window.matchMedia('(max-width: 767px)').matches;

			fullCalendar = new Calendar(calendarEl!, {
				locale: getLocale() === 'ru' ? ruLocale : 'en',
				plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
				initialView: isPhone ? 'listWeek' : 'dayGridMonth',
				headerToolbar: {
					left: 'prev,next today',
					center: 'title',
					right: 'dayGridMonth,timeGridWeek,listWeek'
				},
				buttonText: {
					today: m.common_today(),
					month: m.bookings_view_month(),
					week: m.bookings_view_week(),
					list: m.bookings_view_list()
				},
				noEventsText: m.bookings_no_events(),
				events: allEvents,
				datesSet: (info) => {
					calendarStartDateTime = info.startStr;
					calendarEndDateTime = info.endStr;
				},
				eventContent: (info) => {
					const start = info.event.start;
					const fmt = (d: Date | null) =>
						d
							? formatInTimeZone(d.toISOString(), businessTimezone, {
									hour: 'numeric',
									minute: '2-digit'
								})
							: '';

					const color = (info.event.extendedProps as Record<string, unknown>)
						.serviceColor as string;
					const label = (info.event.extendedProps as Record<string, unknown>).label as
						| string
						| undefined; // a class session's free-text label
					const status = (info.event.extendedProps as Record<string, unknown>).status as
						| BookingStatus
						| undefined; // a booking's status
					const cancelledBy = (info.event.extendedProps as Record<string, unknown>).cancelledBy as
						| string
						| undefined; // "Cancelled by ...", when it was recorded

					const seg = (el: string, cls: string, text: string): HTMLElement => {
						const node = document.createElement(el);
						node.className = cls;
						node.textContent = text;
						return node;
					};

					const dot = seg('span', 'fc-booking-dot', '');
					dot.style.backgroundColor = color;

					const time = seg('span', 'fc-booking-time', fmt(start));
					const title = seg('span', 'fc-booking-title', info.event.title);

					// Cancelled and no-show bookings stay on the calendar but are struck through and faded
					if (status ? bookingStatusFreesSlot(status) : label === 'Cancelled') {
						for (const node of [time, title]) {
							node.style.textDecoration = 'line-through';
							node.style.opacity = '0.6';
						}
					}

					const nodes = [dot, time, title];

					const paymentStatus = (info.event.extendedProps as Record<string, unknown>)
						.paymentStatus as BookingPaymentStatus | null | undefined;
					if (paymentStatus) {
						const statusText = bookingPaymentStatusLabel[paymentStatus]();
						const mark =
							info.view.type === 'listWeek'
								? seg('span', 'fc-booking-payment', statusText)
								: seg('span', 'fc-booking-payment-dot', '');
						mark.style.setProperty('--payment-color', bookingPaymentStatusColor[paymentStatus]);
						mark.title = statusText;
						mark.setAttribute('aria-label', statusText);
						nodes.push(mark);
					}

					if (info.view.type === 'listWeek' && status) {
						const badge = seg('span', 'fc-booking-label', cancelledBy || bookingStatusText(status));
						badge.style.backgroundColor = BOOKING_STATUS_COLORS[status];
						nodes.push(badge);
					} else if (info.view.type === 'listWeek' && label) {
						const badge = seg('span', 'fc-booking-label', labelText(label));
						badge.style.backgroundColor = LABEL_COLORS[label] ?? 'var(--primary)';
						nodes.push(badge);
					}

					return {
						domNodes: nodes
					};
				},
				dateClick: (info) => {
					const clicked = info.date;
					const y = clicked.getFullYear();
					const m = (clicked.getMonth() + 1).toString().padStart(2, '0');
					const d = clicked.getDate().toString().padStart(2, '0');
					initialBookingDate = parseDate(`${y}-${m}-${d}`);
					createDialogOpen = true;
				},

				eventClick: (info) => {
					const p = info.event.extendedProps;

					if (p.kind === 'class-session') {
						selectedClassSessionId = p.classSessionId as string;
						classSessionDialogOpen = true;
						return;
					}

					openBooking(info.event.id, info.event.title, info.event.start!, info.event.end!, p);
				},
				height: '100%',
				expandRows: true,
				handleWindowResize: true
			});
			fullCalendar.render();
		});
	});

	// Update calendar events when they change
	$effect(() => {
		if (fullCalendar) {
			fullCalendar.setOption('events', allEvents);
		}
	});

	$effect(() => {
		if ($page.url.searchParams.get('create') === 'true') {
			initialBookingDate = undefined;
			initialCustomerId = $page.url.searchParams.get('customerId') ?? undefined;
			createDialogOpen = true;
			goto(resolve('/home/bookings'), { replaceState: true, keepFocus: true });
		}
	});
</script>

<ViewBookingDialog
	bind:open={dialogOpen}
	booking={selectedBooking}
	selectedUserRole={selectedBooking ? getUserRole(selectedBooking.userId) : ''}
	selectedUserId={selectedBooking?.userId ?? ''}
/>
<ViewClassSessionDialog
	bind:open={classSessionDialogOpen}
	classSessionId={selectedClassSessionId}
	onDuplicate={duplicateClassSession}
/>
<CreateBookingDialog
	bind:open={createDialogOpen}
	{initialBookingDate}
	{initialCustomer}
	{initialClassSession}
	selectedUserRole={(currentUserRole ?? '') as string}
	selectedUserId={jwtPayload?.userId ?? ''}
/>

<div class="flex h-full min-h-0 flex-1">
	<!-- ── Left: sidebar ──────────────────────────────────────────────────── -->
	<div class="hidden w-56 shrink-0 flex-col gap-5 px-3 pb-4 md:flex">
		<!-- <div class="-mb-2 flex items-center justify-end">
			<Button
				class="rounded-full px-2 py-3"
				size="sm"
				onclick={() => {
					initialBookingDate = undefined;
					createDialogOpen = true;
				}}
			>
				<Plus size={16} />
			</Button>
		</div> -->
		<!-- Your calendars -->
		<div class="flex flex-col gap-1">
			<span class="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
				>{m.bookings_your_calendars()}</span
			>
			{#if currentUser}
				<div
					class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
				>
					<Checkbox
						checked={enabledUserIds.has(currentUser.id)}
						disabled={!canToggleTeam}
						onCheckedChange={(checked) => {
							if (checked) {
								enabledUserIds.add(currentUser.id);
							} else {
								enabledUserIds.delete(currentUser.id);
							}
						}}
					/>
					<Avatar.Root class="size-6 text-[10px]">
						{#if currentUser.avatarUrl}
							<Avatar.Image
								src={currentUser.avatarUrl}
								alt="{currentUser.name.firstName} {currentUser.name.lastName}"
							/>
						{/if}
						<Avatar.Fallback class="bg-primary text-[10px] text-primary-foreground">
							{currentUser.name.firstName[0]}{currentUser.name.lastName[0]}
						</Avatar.Fallback>
					</Avatar.Root>
					<span class="truncate text-sm"
						>{currentUser.name.firstName} {currentUser.name.lastName}</span
					>
				</div>
			{/if}
			<button
				type="button"
				class="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
			>
				<Plus size={13} />
				{m.bookings_connect_calendar()}
			</button>
		</div>

		<!-- Payment filter -->
		<div class="flex flex-col gap-1">
			<span
				class="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
				id="bookings-payment-filter-label">{m.bookings_payment_filter()}</span
			>
			<Select.Root type="single" bind:value={paymentFilter}>
				<Select.Trigger class="mx-2 w-auto text-xs" aria-labelledby="bookings-payment-filter-label">
					{paymentFilterOptions.find((o) => o.value === paymentFilter)?.label}
				</Select.Trigger>
				<Select.Content>
					{#each paymentFilterOptions as option (option.value)}
						<Select.Item value={option.value}>{option.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>
		</div>
		<!-- Team -->
		{#if teamMembers.length > 0}
			<div class="flex flex-col gap-1">
				<span class="px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
					>{m.bookings_team()}</span
				>
				{#each teamMembers as user (user.id)}
					<div
						class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
					>
						<Checkbox
							checked={enabledUserIds.has(user.id)}
							disabled={!canToggleTeam}
							onCheckedChange={(checked) => {
								if (checked) {
									enabledUserIds.add(user.id);
								} else {
									enabledUserIds.delete(user.id);
								}
							}}
						/>
						<Avatar.Root class="size-6 text-[10px]">
							{#if user.avatarUrl}
								<Avatar.Image
									src={user.avatarUrl}
									alt="{user.name.firstName} {user.name.lastName}"
								/>
							{/if}
							<Avatar.Fallback class="bg-muted text-[10px] text-muted-foreground">
								{user.name.firstName[0]}{user.name.lastName[0]}
							</Avatar.Fallback>
						</Avatar.Root>
						<div class="flex min-w-0 flex-col">
							<span class="truncate text-sm">{user.name.firstName} {user.name.lastName}</span>
							<span class="truncate text-xs text-muted-foreground">{roleLabel(user.role)}</span>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<!-- ── Right: calendar ───────────────────────────────────────────────── -->
	<div class="flex min-w-0 flex-1 flex-col overflow-hidden px-2 md:px-0">
		<!-- <div class="min-w-0">
				<h2 class="truncate text-sm font-medium">
					{#if selectedUser?.id === currentUser?.id}
						Your Calendar
					{:else if selectedUser}
						{selectedUser.name.firstName} {selectedUser.name.lastName}'s Calendar
					{:else}
						Calendar
					{/if}
				</h2>
				<p class="truncate text-xs text-muted-foreground">
					{#if effectiveUserId !== jwtPayload?.userId}
						Team member calendar
					{:else if isElevatedRole}
						{businessStore.selectedBusiness?.name ?? 'Calendar'}
					{:else}
						Your calendar
					{/if}
				</p>
			</div> -->
		<div id="calendar" class="calendar-wrapper"></div>
	</div>
</div>

<style>
	.calendar-wrapper {
		height: 100%;
		min-height: 90dvh;
		font-size: 0.8rem;
		font-family: 'Roboto Variable', sans-serif;
	}

	:global(.calendar-wrapper .fc) {
		font-family: 'Roboto Variable', sans-serif;
	}

	@media (max-width: 767px) {
		:global(.calendar-wrapper .fc-header-toolbar) {
			flex-wrap: wrap;
			gap: 0.5rem;
		}

		:global(.calendar-wrapper .fc-toolbar-title) {
			font-size: 1rem;
		}
	}

	:global(.calendar-wrapper .fc-scrollgrid),
	:global(.calendar-wrapper .fc-scrollgrid td),
	:global(.calendar-wrapper .fc-scrollgrid th) {
		border-width: 0.8px !important;
		border-color: var(--border) !important;
	}

	:global(.calendar-wrapper .fc-scrollgrid) {
		border-left-width: 0 !important;
		border-right-width: 0 !important;
		border-top-width: 0 !important;
		border-bottom-width: 0 !important;
	}

	:global(.calendar-wrapper .fc-col-header-cell),
	:global(.calendar-wrapper .fc-scrollgrid-section-header td),
	:global(.calendar-wrapper .fc-scrollgrid-section-header th) {
		border-bottom-width: 0.8px !important;
		border-color: var(--border) !important;
	}

	/* ── Today highlight → shadcn primary ── */
	:global(.calendar-wrapper .fc-day-today) {
		background-color: color-mix(in oklch, var(--primary) 10%, transparent) !important;
	}

	:global(.calendar-wrapper .fc-timegrid-col.fc-day-today) {
		background-color: color-mix(in oklch, var(--primary) 8%, transparent) !important;
	}

	:global(.dark .calendar-wrapper .fc-day-today) {
		background-color: color-mix(in oklch, var(--primary) 25%, transparent) !important;
	}

	:global(.dark .calendar-wrapper .fc-timegrid-col.fc-day-today) {
		background-color: color-mix(in oklch, var(--primary) 20%, transparent) !important;
	}

	/* ── List view ── */

	/* Container */
	:global(.calendar-wrapper .fc-list),
	:global(.calendar-wrapper .fc-list-table) {
		background: transparent !important;
	}

	/* Day header row */
	:global(.calendar-wrapper .fc-list-day > td),
	:global(.calendar-wrapper .fc-list-day-cushion) {
		background-color: color-mix(in oklch, var(--primary) 15%, transparent) !important;
		border-color: var(--border) !important;
	}

	:global(.calendar-wrapper .fc-list-day-cushion a),
	:global(.calendar-wrapper .fc-list-day-text),
	:global(.calendar-wrapper .fc-list-day-side-text) {
		color: var(--primary) !important;
		text-decoration: none !important;
	}

	/* Event rows */
	:global(.calendar-wrapper .fc-list-event) {
		background-color: transparent !important;
	}

	:global(.calendar-wrapper .fc-list-event:hover td) {
		background-color: var(--accent) !important;
		cursor: pointer;
	}

	:global(.calendar-wrapper .fc-list-event td) {
		border-color: var(--border) !important;
	}

	/* Event time */
	:global(.calendar-wrapper .fc-list-event-time) {
		display: none;
	}

	/* Event title */
	:global(.calendar-wrapper .fc-list-event-title) {
		display: flex;
		align-items: center;
	}

	:global(.calendar-wrapper .fc-list-event-title a) {
		display: flex;
		align-items: center;
		color: var(--foreground) !important;
		text-decoration: none !important;
	}

	/* Empty state */
	:global(.calendar-wrapper .fc-list-empty),
	:global(.calendar-wrapper .fc-list-empty-cushion) {
		background: transparent !important;
		color: var(--muted-foreground) !important;
	}

	:global(.calendar-wrapper .fc-list-empty) {
		font-size: 0.85rem;
		color: var(--muted-foreground);
	}

	/* ── FullCalendar buttons → shadcn primary theme ── */
	:global(.calendar-wrapper .fc-button-primary) {
		background-color: var(--primary);
		color: var(--primary-foreground);
		border-color: var(--primary);
		border-radius: var(--radius);
		box-shadow: none;
		outline: none;
	}

	:global(.calendar-wrapper .fc-button-primary:hover) {
		background-color: color-mix(in oklch, var(--primary) 85%, black);
		border-color: color-mix(in oklch, var(--primary) 85%, black);
	}

	:global(.calendar-wrapper .fc-button-primary:focus) {
		box-shadow:
			0 0 0 2px var(--background),
			0 0 0 4px var(--ring);
	}

	:global(.calendar-wrapper .fc-button-primary:disabled) {
		background-color: var(--primary);
		border-color: var(--primary);
		opacity: 0.4;
		cursor: not-allowed;
	}

	:global(.calendar-wrapper .fc-button-primary:not(:disabled):active),
	:global(.calendar-wrapper .fc-button-primary:not(:disabled).fc-button-active) {
		background-color: color-mix(in oklch, var(--primary) 75%, black);
		border-color: color-mix(in oklch, var(--primary) 75%, black);
		box-shadow: none;
	}

	:global(.calendar-wrapper .fc-button:focus),
	:global(.calendar-wrapper .fc-button:active),
	:global(.calendar-wrapper .fc-button-primary:not(:disabled):active:focus),
	:global(.calendar-wrapper .fc-button-primary:not(:disabled).fc-button-active:focus) {
		box-shadow: none !important;
		outline: none !important;
	}

	/* ── Booking event content ── */
	:global(.calendar-wrapper .fc-event) {
		background-color: transparent !important;
		border: none !important;
		border-radius: 4px !important;
	}

	:global(.calendar-wrapper .fc-booking-dot) {
		display: inline-block;
		width: 8px;
		height: 8px;
		min-width: 8px;
		border-radius: 50%;
		flex-shrink: 0;
		margin-right: 6px;
	}

	:global(.calendar-wrapper .fc-booking-time) {
		display: inline-block;
		font-size: 0.7rem;
		font-weight: 700;
		white-space: nowrap;
		color: var(--foreground);
		margin-right: 6px;
	}

	:global(.calendar-wrapper .fc-booking-title) {
		display: inline-block;
		font-size: 0.75rem;
		font-weight: 500;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--foreground);
	}

	/* single-line row layout for both month & timeGrid */
	:global(.calendar-wrapper .fc-event .fc-event-main) {
		padding: 1px 5px 1px 4px !important;
		display: flex;
		align-items: center;
		min-width: 0;
	}

	:global(.calendar-wrapper .fc-event-main > .fc-booking-time) {
		flex-shrink: 0;
	}

	:global(.calendar-wrapper .fc-event-main > .fc-booking-title) {
		flex: 1 1 auto;
		min-width: 0;
	}

	:global(.calendar-wrapper .fc-booking-label) {
		display: inline-block;
		font-size: 0.6rem;
		font-weight: 600;
		padding: 1px 6px;
		border-radius: 9999px;
		color: white;
		margin-left: 8px;
		white-space: nowrap;
		line-height: 1.4;
	}

	/* Online payment state: a pill in the list view, a ring dot in the grids */
	:global(.calendar-wrapper .fc-booking-payment) {
		display: inline-block;
		font-size: 0.6rem;
		font-weight: 600;
		padding: 0 6px;
		border: 1px solid var(--payment-color);
		color: var(--payment-color);
		margin-left: 8px;
		white-space: nowrap;
		line-height: 1.4;
	}

	:global(.calendar-wrapper .fc-booking-payment-dot) {
		flex-shrink: 0;
		width: 7px;
		height: 7px;
		border-radius: 9999px;
		border: 2px solid var(--payment-color);
		margin-left: 2px;
	}
</style>
