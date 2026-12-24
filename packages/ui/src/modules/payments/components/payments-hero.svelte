<!--
	Shown on Payments while no payment provider is connected: why to take payments online,
	and the way in. The card, coins and checkout on the right are illustrations in the
	business's currency, not live data.
-->
<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import CircleCheck from '@tabler/icons-svelte/icons/circle-check-filled';
	import ArrowRight from '@tabler/icons-svelte/icons/arrow-right';
	import Scissors from '@tabler/icons-svelte/icons/scissors';
	import ShieldCheck from '@tabler/icons-svelte/icons/shield-check';
	import YooKassaLogo from '../yookassa/yookassa-logo.svelte';
	import { intlLocale } from '$lib/i18n/locale';
	import { formatMoney } from '../payment-format';

	let {
		currency,
		onconnect,
		disabled = false
	}: {
		/** The business's currency: the example amounts are shown in it. */
		currency: string;
		onconnect: () => void;
		disabled?: boolean;
	} = $props();

	/** The currency's symbol for the coin, e.g. "$" or "₽"; its code if it has none. */
	const symbol = $derived.by(() => {
		try {
			return (
				new Intl.NumberFormat(intlLocale(), {
					style: 'currency',
					currency,
					currencyDisplay: 'narrowSymbol'
				})
					.formatToParts(0)
					.find((part) => part.type === 'currency')?.value ?? currency
			);
		} catch {
			return currency;
		}
	});

	const benefits = $derived([
		m.payments_hero_benefit_no_shows(),
		m.payments_hero_benefit_faster(),
		m.payments_hero_benefit_secure()
	]);
</script>

<section
	class="relative isolate grid overflow-hidden rounded-xl border border-indigo-500/30 bg-linear-to-br from-indigo-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/20 md:grid-cols-[1fr_24rem] dark:border-indigo-400/20 dark:from-indigo-950 dark:via-indigo-950 dark:to-violet-950 dark:shadow-none"
>
	<!-- Background: soft glows and a dot grid -->
	<div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10">
		<div
			class="absolute -top-24 -left-16 size-72 rounded-full bg-white/15 blur-3xl dark:bg-indigo-500/20"
		></div>
		<div
			class="absolute -right-10 -bottom-28 size-80 rounded-full bg-violet-300/30 blur-3xl dark:bg-violet-600/20"
		></div>
		<svg class="absolute inset-0 size-full opacity-[0.12] dark:opacity-[0.08]">
			<defs>
				<pattern id="payments-hero-dots" width="18" height="18" patternUnits="userSpaceOnUse">
					<circle cx="1.5" cy="1.5" r="1.5" fill="white" />
				</pattern>
			</defs>
			<rect width="100%" height="100%" fill="url(#payments-hero-dots)" />
		</svg>
	</div>

	<div class="flex flex-col gap-5 p-6 sm:p-8">
		<span
			class="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-white uppercase ring-1 ring-white/20 dark:bg-indigo-400/10 dark:text-indigo-200 dark:ring-indigo-400/20"
		>
			<span class="size-1.5 rounded-full bg-emerald-300"></span>
			{m.payments_hero_eyebrow()}
		</span>

		<div class="flex flex-col gap-2">
			<h2 class="text-2xl font-semibold tracking-tight">{m.payments_hero_title()}</h2>
			<p class="max-w-md text-sm leading-relaxed text-indigo-100 dark:text-indigo-200/80">
				{m.payments_hero_body()}
			</p>
		</div>

		<ul class="flex flex-wrap gap-2">
			{#each benefits as benefit (benefit)}
				<li
					class="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/15 dark:bg-white/5 dark:text-indigo-100"
				>
					<CircleCheck size={14} class="text-emerald-300" />
					{benefit}
				</li>
			{/each}
		</ul>

		<div class="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
			<button
				type="button"
				{disabled}
				onclick={onconnect}
				class="group inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400 dark:focus-visible:ring-offset-indigo-950"
			>
				{m.payments_hero_cta()}
				<ArrowRight size={16} class="transition-transform group-hover:translate-x-0.5" />
			</button>
			<div class="flex items-center gap-2 text-xs text-indigo-100 dark:text-indigo-200/70">
				{m.payments_hero_works_with()}
				<span
					class="inline-flex items-center gap-1.5 rounded-md bg-white px-2 py-1 font-medium text-slate-900 dark:bg-white/10 dark:text-white"
				>
					<YooKassaLogo class="size-4" />
					YooKassa
				</span>
			</div>
		</div>
	</div>

	<!-- Illustration: a card, coins and a deposit at checkout -->
	<div class="relative hidden min-h-64 md:block" aria-hidden="true">
		<!-- Bank card -->
		<svg viewBox="0 0 200 126" class="absolute top-10 left-2 w-44 -rotate-12 drop-shadow-xl">
			<defs>
				<linearGradient id="payments-hero-card" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stop-color="#a5b4fc" />
					<stop offset="1" stop-color="#7c3aed" />
				</linearGradient>
			</defs>
			<rect width="200" height="126" rx="14" fill="url(#payments-hero-card)" />
			<circle cx="168" cy="22" r="40" fill="white" fill-opacity="0.12" />
			<rect x="18" y="34" width="30" height="22" rx="4" fill="#fde68a" />
			<path d="M18 45h30M33 34v22" stroke="#d97706" stroke-opacity="0.5" stroke-width="1.2" />
			<path
				d="M60 40a10 10 0 0 1 0 12M65 36a16 16 0 0 1 0 20"
				stroke="white"
				stroke-width="2.2"
				fill="none"
				stroke-linecap="round"
			/>
			<g fill="white" fill-opacity="0.9">
				<rect x="18" y="78" width="30" height="6" rx="3" />
				<rect x="54" y="78" width="30" height="6" rx="3" />
				<rect x="90" y="78" width="30" height="6" rx="3" />
				<rect x="126" y="78" width="30" height="6" rx="3" />
			</g>
			<rect x="18" y="100" width="62" height="5" rx="2.5" fill="white" fill-opacity="0.6" />
			<circle cx="160" cy="104" r="10" fill="#f43f5e" fill-opacity="0.9" />
			<circle cx="174" cy="104" r="10" fill="#f59e0b" fill-opacity="0.9" />
		</svg>

		<!-- Coins -->
		<svg viewBox="0 0 64 64" class="absolute top-4 left-4 w-11 drop-shadow-lg">
			<circle cx="32" cy="32" r="28" fill="#fbbf24" />
			<circle cx="32" cy="32" r="21" fill="none" stroke="#f59e0b" stroke-width="3" />
			<text
				x="32"
				y="33"
				text-anchor="middle"
				dominant-baseline="central"
				font-size={symbol.length > 1 ? 16 : 26}
				font-weight="800"
				fill="#b45309"
				font-family="system-ui, sans-serif">{symbol}</text
			>
		</svg>
		<svg viewBox="0 0 64 64" class="absolute bottom-6 left-10 w-8 rotate-12 drop-shadow-lg">
			<circle cx="32" cy="32" r="28" fill="#fcd34d" />
			<circle cx="32" cy="32" r="21" fill="none" stroke="#f59e0b" stroke-width="3" />
		</svg>

		<!-- Sparkles -->
		<svg viewBox="0 0 24 24" class="absolute bottom-16 left-32 w-4 text-white/70">
			<path d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5z" fill="currentColor" />
		</svg>
		<svg viewBox="0 0 24 24" class="absolute top-16 right-44 w-3 text-amber-200/80">
			<path d="M12 0l2.5 9.5L24 12l-9.5 2.5L12 24l-2.5-9.5L0 12l9.5-2.5z" fill="currentColor" />
		</svg>

		<!-- Checkout -->
		<div
			class="absolute right-6 bottom-6 w-52 rounded-xl bg-white p-4 text-slate-900 shadow-2xl ring-1 ring-black/5 dark:bg-slate-900 dark:text-slate-100 dark:ring-white/10"
		>
			<div class="flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-white/10">
				<span
					class="flex size-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300"
				>
					<Scissors size={16} />
				</span>
				<span class="flex flex-col">
					<span class="text-xs font-medium">{m.payments_hero_preview_service()}</span>
					<span class="text-[11px] text-slate-500 dark:text-slate-400">
						{m.payments_hero_preview_when()}
					</span>
				</span>
			</div>
			<dl class="flex flex-col gap-1.5 py-3 text-[11px]">
				<div class="flex justify-between">
					<dt class="text-slate-500 dark:text-slate-400">{m.payments_hero_preview_total()}</dt>
					<dd>{formatMoney(100, currency)}</dd>
				</div>
				<div class="flex justify-between font-semibold">
					<dt>{m.payments_hero_preview_deposit()}</dt>
					<dd>{formatMoney(30, currency)}</dd>
				</div>
			</dl>
			<span
				class="flex h-8 items-center justify-center gap-1.5 rounded-md bg-indigo-600 text-[11px] font-semibold text-white"
			>
				<ShieldCheck size={13} />
				{m.payments_hero_preview_pay()}
			</span>
		</div>

		<!-- Received toast -->
		<span
			class="absolute top-5 right-5 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-slate-900 shadow-lg dark:bg-slate-800 dark:text-slate-100"
		>
			<CircleCheck size={14} class="text-emerald-500" />
			{m.payments_hero_preview_received()} · {formatMoney(30, currency)}
		</span>
	</div>
</section>
