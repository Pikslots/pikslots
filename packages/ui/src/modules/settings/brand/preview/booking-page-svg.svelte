<script lang="ts">
	import type { BrandButtonShape } from '@pikslots/shared';
	import {
		timeZoneLabel,
		todayKeyIn,
		type BookingPreviewData,
		type PreviewDevice
	} from './booking-preview.types';

	let { data, device }: { data: BookingPreviewData; device: PreviewDevice } = $props();

	const uid = $props.id();

	// ________theme________________________________________
	const PALETTES = {
		light: {
			bg: '#ffffff',
			fg: '#1f1a1f',
			muted: '#f4f2f4',
			mutedFg: '#7a6e78',
			border: '#e8e5e8',
			card: '#ffffff'
		},
		dark: {
			bg: '#1f1a1f',
			fg: '#fafafa',
			muted: '#3a2f38',
			mutedFg: '#b3aab1',
			border: 'rgba(255,255,255,0.1)',
			card: '#2c242b'
		}
	};

	let prefersDark = $state(false);

	$effect(() => {
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		prefersDark = mq.matches;
		const handler = (e: MediaQueryListEvent) => (prefersDark = e.matches);
		mq.addEventListener('change', handler);
		return () => mq.removeEventListener('change', handler);
	});

	const isDark = $derived(data.theme === 'dark' || (data.theme === 'system' && prefersDark));
	const c = $derived(isDark ? PALETTES.dark : PALETTES.light);

	// ________helpers______________________________________
	function buttonRadius(shape: BrandButtonShape, height: number): number {
		if (shape === 'pill') return height / 2;
		if (shape === 'rounded') return 12;
		return 0;
	}

	/** Picks a readable label colour for text drawn on top of the brand colour. */
	function contrastText(hex: string): string {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
		if (!m) return '#ffffff';
		const n = parseInt(m[1], 16);
		const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
		const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
		return luminance > 0.6 ? '#111111' : '#ffffff';
	}

	/** SVG text does not wrap, so split into lines by approximate character width. */
	function wrapText(text: string, width: number, fontSize: number, maxLines: number): string[] {
		const maxChars = Math.max(1, Math.floor(width / (fontSize * 0.55)));
		const words = text.trim().split(/\s+/).filter(Boolean);
		const lines: string[] = [];
		let current = '';

		for (const word of words) {
			const next = current ? `${current} ${word}` : word;
			if (next.length <= maxChars) {
				current = next;
				continue;
			}
			if (current) lines.push(current);
			current = word.length > maxChars ? word.slice(0, maxChars) : word;
			if (lines.length === maxLines) break;
		}
		if (current && lines.length < maxLines) lines.push(current);

		if (lines.length === maxLines && lines.join(' ').length < text.trim().length) {
			const last = lines[maxLines - 1];
			lines[maxLines - 1] = `${last.slice(0, Math.max(0, maxChars - 1))}…`;
		}
		return lines;
	}

	function initials(name: string): string {
		return (
			name
				.split(/\s+/)
				.filter(Boolean)
				.slice(0, 2)
				.map((w) => w[0]?.toUpperCase())
				.join('') || '?'
		);
	}

	// ________layout_______________________________________
	const W = $derived(device === 'desktop' ? 1024 : 768);
	const PAD = 32;
	const NAV_H = 56;
	const BANNER_H = $derived(device === 'desktop' ? 220 : 180);
	const contentTop = $derived(NAV_H + BANNER_H + PAD);

	// Desktop: services left, card right. Tablet: card on top, everything stacked.
	const cardW = $derived(device === 'desktop' ? 320 : W - PAD * 2);
	const cardX = $derived(device === 'desktop' ? W - PAD - cardW : PAD);
	const cardY = $derived(contentTop);

	const mainX = PAD;
	const mainW = $derived(device === 'desktop' ? W - PAD * 3 - cardW : W - PAD * 2);

	const btnH = 44;
	const btnRadius = $derived(buttonRadius(data.buttonShape, btnH));
	const btnText = $derived(contrastText(data.brandColor));

	const aboutLines = $derived(wrapText(data.about, cardW - 48, 13, 3));
	const locationLines = $derived(wrapText(data.locationLine, cardW - 72, 13, 2));

	// Sunday-first, like the public booking page's hours list.
	const HOURS_ORDER = [
		'sunday',
		'monday',
		'tuesday',
		'wednesday',
		'thursday',
		'friday',
		'saturday'
	] as const;
	const HOURS_ROW_H = 26;
	const todayKey = $derived(todayKeyIn(data.timeZone));
	const tzLabel = $derived(timeZoneLabel(data.timeZone));
	const hoursRows = $derived(
		HOURS_ORDER.map((key) => data.weekHours.find((d) => d.key === key)).filter((d) => !!d)
	);

	/** "9:00 AM" -> "9 AM", matching the booking page. */
	function shortTime(label: string): string {
		return label.replace(':00 ', ' ');
	}

	// Card body is built top-down; each row advances `y`.
	const cardRows = $derived.by(() => {
		let y = cardY + 24;
		const logo = { y };
		y += 72 + 20;
		const name = { y: y + 18 };
		y += 26;
		const industry = { y: y + 14 };
		y += 26;
		const about = { y: y + 14 };
		y += aboutLines.length ? aboutLines.length * 18 + 12 : 0;
		const book = { y };
		y += btnH + 24;
		const divider = { y };
		y += 20;

		const info: { key: string; label: string; y: number; lines: string[] }[] = [];
		const push = (key: string, label: string, lines: string[]) => {
			if (!lines.length || !lines[0]) return;
			info.push({ key, label, y, lines });
			y += lines.length * 18 + 14;
		};
		push('email', '✉', [data.primaryEmail]);
		push('phone', '☎', [data.primaryPhone]);
		push('location', '⌖', locationLines);

		const hours = { y, rowsY: y + 30, tzY: 0 };
		if (hoursRows.length) {
			y = hours.rowsY + hoursRows.length * HOURS_ROW_H;
			hours.tzY = y + 18;
			y += tzLabel ? 34 : 8;
		}

		const links = { y: y + 4 };
		if (data.links.length) y += 40;

		return { logo, name, industry, about, book, divider, info, hours, links, bottom: y + 8 };
	});

	const mainTop = $derived(device === 'desktop' ? contentTop : cardRows.bottom + PAD);

	const SERVICE_ROW_H = 76;
	const SERVICE_COUNT = 3;
	const servicesY = $derived(mainTop + 32);
	const serviceBtn = $derived({ w: 88, h: 34, r: buttonRadius(data.buttonShape, 34) });

	const goodToKnowY = $derived(servicesY + SERVICE_COUNT * (SERVICE_ROW_H + 12) + 24);

	const GALLERY_COLS = 3;
	const GALLERY_ROWS = 2;
	const GALLERY_GAP = 12;
	const galleryTitleY = $derived(goodToKnowY + 72);
	const galleryY = $derived(galleryTitleY + 20);
	const galleryCellW = $derived((mainW - GALLERY_GAP * (GALLERY_COLS - 1)) / GALLERY_COLS);
	const galleryCellH = $derived(device === 'desktop' ? 120 : 140);
	const galleryCells = $derived(
		Array.from({ length: GALLERY_COLS * GALLERY_ROWS }, (_, i) => ({
			x: mainX + (i % GALLERY_COLS) * (galleryCellW + GALLERY_GAP),
			y: galleryY + Math.floor(i / GALLERY_COLS) * (galleryCellH + GALLERY_GAP),
			url: data.galleryUrls[i] ?? null
		}))
	);

	const H = $derived(
		Math.max(
			galleryY + GALLERY_ROWS * (galleryCellH + GALLERY_GAP) + PAD,
			device === 'desktop' ? cardRows.bottom + PAD : 0
		)
	);

	const ariaLabel = $derived(`Booking page preview for ${data.name || 'your business'}`);
</script>

<svg
	viewBox="0 0 {W} {H}"
	width="100%"
	role="img"
	aria-label={ariaLabel}
	font-family="ui-sans-serif, system-ui, sans-serif"
	data-testid="booking-preview-svg"
>
	<defs>
		<clipPath id="{uid}-banner">
			<rect x="0" y={NAV_H} width={W} height={BANNER_H} />
		</clipPath>
		<clipPath id="{uid}-logo">
			<circle cx={cardX + 24 + 36} cy={cardRows.logo.y + 36} r="36" />
		</clipPath>
		{#each galleryCells as cell, i (i)}
			<clipPath id="{uid}-gallery-{i}">
				<rect x={cell.x} y={cell.y} width={galleryCellW} height={galleryCellH} rx="10" />
			</clipPath>
		{/each}
	</defs>

	<!-- Page background -->
	<rect width={W} height={H} fill={c.bg} />

	<!-- Nav -->
	<rect width={W} height={NAV_H} fill={c.bg} />
	<line x1="0" y1={NAV_H} x2={W} y2={NAV_H} stroke={c.border} />
	{#each ['Services', 'Team', 'Gallery', 'Reviews'] as tab, i (tab)}
		<text
			x={PAD + i * 92}
			y={NAV_H / 2 + 5}
			font-size="14"
			font-weight={i === 0 ? 600 : 400}
			fill={i === 0 ? c.fg : c.mutedFg}>{tab}</text
		>
	{/each}

	<!-- Banner -->
	<rect x="0" y={NAV_H} width={W} height={BANNER_H} fill={c.muted} />
	{#if data.bannerUrl}
		<image
			href={data.bannerUrl}
			x="0"
			y={NAV_H}
			width={W}
			height={BANNER_H}
			preserveAspectRatio="xMidYMid slice"
			clip-path="url(#{uid}-banner)"
		/>
	{/if}

	<!-- Business info card -->
	<rect
		x={cardX}
		y={cardY}
		width={cardW}
		height={cardRows.bottom - cardY}
		rx="16"
		fill={c.card}
		stroke={c.border}
	/>

	<circle cx={cardX + 60} cy={cardRows.logo.y + 36} r="36" fill={c.muted} stroke={c.border} />
	{#if data.logoUrl}
		<image
			href={data.logoUrl}
			x={cardX + 24}
			y={cardRows.logo.y}
			width="72"
			height="72"
			preserveAspectRatio="xMidYMid slice"
			clip-path="url(#{uid}-logo)"
		/>
	{:else}
		<text
			x={cardX + 60}
			y={cardRows.logo.y + 44}
			text-anchor="middle"
			font-size="22"
			font-weight="600"
			fill={c.mutedFg}>{initials(data.name)}</text
		>
	{/if}

	<text x={cardX + 24} y={cardRows.name.y} font-size="20" font-weight="700" fill={c.fg}>
		{data.name || 'Your business name'}
	</text>
	{#if data.industryLabel}
		<text x={cardX + 24} y={cardRows.industry.y} font-size="13" fill={c.mutedFg}>
			{data.industryLabel}
		</text>
	{/if}
	{#if aboutLines.length}
		<text x={cardX + 24} y={cardRows.about.y} font-size="13" fill={c.mutedFg}>
			{#each aboutLines as line, i (i)}
				<tspan x={cardX + 24} dy={i === 0 ? 0 : 18}>{line}</tspan>
			{/each}
		</text>
	{/if}

	<rect
		x={cardX + 24}
		y={cardRows.book.y}
		width={cardW - 48}
		height={btnH}
		rx={btnRadius}
		fill={data.brandColor}
	/>
	<text
		x={cardX + cardW / 2}
		y={cardRows.book.y + btnH / 2 + 5}
		text-anchor="middle"
		font-size="14"
		font-weight="600"
		fill={btnText}>Book now</text
	>

	<line
		x1={cardX + 24}
		y1={cardRows.divider.y}
		x2={cardX + cardW - 24}
		y2={cardRows.divider.y}
		stroke={c.border}
	/>

	{#each cardRows.info as row (row.key)}
		<text x={cardX + 24} y={row.y + 13} font-size="14" fill={c.mutedFg}>{row.label}</text>
		<text x={cardX + 48} y={row.y + 13} font-size="13" fill={c.fg}>
			{#each row.lines as line, i (i)}
				<tspan x={cardX + 48} dy={i === 0 ? 0 : 18}>{line}</tspan>
			{/each}
		</text>
	{/each}

	{#if hoursRows.length}
		<line
			x1={cardX + 24}
			y1={cardRows.hours.y}
			x2={cardX + cardW - 24}
			y2={cardRows.hours.y}
			stroke={c.border}
		/>
		<text x={cardX + 24} y={cardRows.hours.y + 22} font-size="14" font-weight="600" fill={c.fg}>
			Opening hours
		</text>
		{#each hoursRows as day, i (day.key)}
			{@const isToday = day.key === todayKey}
			{@const rowY = cardRows.hours.rowsY + i * HOURS_ROW_H}
			{@const color = isToday ? c.fg : c.mutedFg}
			{@const weight = isToday ? 600 : 400}
			{#if i > 0}
				<line x1={cardX + 24} y1={rowY} x2={cardX + cardW - 24} y2={rowY} stroke={c.border} />
			{/if}
			<text x={cardX + 24} y={rowY + 18} font-size="13" font-weight={weight} fill={color}>
				{day.label}
			</text>
			<text
				x={cardX + cardW - 24}
				y={rowY + 18}
				text-anchor="end"
				font-size="13"
				font-weight={weight}
				fill={day.enabled ? color : c.mutedFg}
			>
				{day.enabled ? `${shortTime(day.open)} - ${shortTime(day.close)}` : 'Closed'}
			</text>
		{/each}
		{#if tzLabel}
			<text
				x={cardX + cardW / 2}
				y={cardRows.hours.tzY}
				text-anchor="middle"
				font-size="11"
				fill={c.mutedFg}
			>
				Time zone ({tzLabel})
			</text>
		{/if}
	{/if}

	{#each data.links.slice(0, 8) as link, i (link.label)}
		<circle
			cx={cardX + 24 + 16 + i * 40}
			cy={cardRows.links.y + 16}
			r="16"
			fill={c.muted}
			stroke={c.border}
		/>
		<text
			x={cardX + 24 + 16 + i * 40}
			y={cardRows.links.y + 21}
			text-anchor="middle"
			font-size="13"
			font-weight="600"
			fill={c.fg}>{link.label[0]?.toUpperCase()}</text
		>
	{/each}

	<!-- Services -->
	<text x={mainX} y={mainTop + 14} font-size="18" font-weight="700" fill={c.fg}>Services</text>
	{#each { length: SERVICE_COUNT } as _, i (i)}
		{@const rowY = servicesY + i * (SERVICE_ROW_H + 12)}
		<rect
			x={mainX}
			y={rowY}
			width={mainW}
			height={SERVICE_ROW_H}
			rx="12"
			fill={c.card}
			stroke={c.border}
		/>
		<rect x={mainX + 20} y={rowY + 22} width={mainW * 0.35} height="12" rx="6" fill={c.muted} />
		<rect x={mainX + 20} y={rowY + 44} width={mainW * 0.2} height="10" rx="5" fill={c.muted} />
		<rect
			x={mainX + mainW - 20 - serviceBtn.w}
			y={rowY + (SERVICE_ROW_H - serviceBtn.h) / 2}
			width={serviceBtn.w}
			height={serviceBtn.h}
			rx={serviceBtn.r}
			fill={data.brandColor}
		/>
		<text
			x={mainX + mainW - 20 - serviceBtn.w / 2}
			y={rowY + SERVICE_ROW_H / 2 + 5}
			text-anchor="middle"
			font-size="13"
			font-weight="600"
			fill={btnText}>Book</text
		>
	{/each}

	<!-- Good to know -->
	<line x1={mainX} y1={goodToKnowY} x2={mainX + mainW} y2={goodToKnowY} stroke={c.border} />
	<text x={mainX} y={goodToKnowY + 24} font-size="12" font-weight="600" fill={c.mutedFg}>
		Good to know
	</text>
	<text x={mainX} y={goodToKnowY + 48} font-size="14" fill={c.fg} text-decoration="underline">
		Booking policy
	</text>

	<!-- Gallery -->
	<text x={mainX} y={galleryTitleY} font-size="18" font-weight="700" fill={c.fg}>Gallery</text>
	{#each galleryCells as cell, i (i)}
		<rect x={cell.x} y={cell.y} width={galleryCellW} height={galleryCellH} rx="10" fill={c.muted} />
		{#if cell.url}
			<image
				href={cell.url}
				x={cell.x}
				y={cell.y}
				width={galleryCellW}
				height={galleryCellH}
				preserveAspectRatio="xMidYMid slice"
				clip-path="url(#{uid}-gallery-{i})"
			/>
		{/if}
	{/each}
</svg>
