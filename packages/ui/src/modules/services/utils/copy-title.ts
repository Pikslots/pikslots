const TITLE_MAX_LENGTH = 255; // the API's limit for service and class titles

/**
 * The title for a copy, built by `format`, e.g. "Haircut (copy)".
 * A long title is shortened first so the result stays within the limit.
 */
export function copyTitle(title: string, format: (title: string) => string): string {
	const overflow = format(title).length - TITLE_MAX_LENGTH;
	if (overflow <= 0) return format(title);
	return format(title.slice(0, title.length - overflow).trimEnd());
}
