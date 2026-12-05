import type { BrandButtonShape } from '@pikslots/shared';

/** Corner radius for brand buttons, matching the settings preview. */
export function brandButtonRadius(shape: BrandButtonShape | string): string {
	const s = shape.trim();
	if (s === 'pill') return '9999px';
	if (s === 'rounded') return '12px';
	return '0px';
}

/** Picks a readable label colour for text drawn on top of the brand colour. */
export function brandContrastText(hex: string): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	if (!m) return '#ffffff';
	const n = parseInt(m[1], 16);
	const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
	return luminance > 0.6 ? '#111111' : '#ffffff';
}

/**
 * CSS custom properties consumed by booking page components:
 * `bg-(--brand) text-(--brand-foreground) rounded-(--brand-radius)`.
 */
export function brandStyleVars(brandColor: string, shape: BrandButtonShape | string): string {
	return [
		`--brand: ${brandColor}`,
		`--brand-foreground: ${brandContrastText(brandColor)}`,
		`--brand-radius: ${brandButtonRadius(shape)}`
	].join('; ');
}
