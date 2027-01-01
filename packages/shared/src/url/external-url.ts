const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * A link a business typed in (its website, socials, terms, redirect), made safe to
 * put in an `href` or assign to `location`: only http and https links come back.
 * Anything else, such as `javascript:` or `data:`, gives undefined, so it can never
 * run on the booking page. A link without a scheme ("example.com") gets https.
 */
export function safeExternalUrl(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  // A path on its own is not a link to anywhere else.
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return undefined;

  const candidate =
    HAS_SCHEME.test(trimmed) || trimmed.startsWith('//') ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate, 'https://invalid.invalid');
  } catch {
    return undefined;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (url.hostname === 'invalid.invalid') return undefined;
  return url.href;
}

const HOST_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TOP_LEVEL_DOMAIN = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/**
 * Whether a business can save this as one of its links: an http or https link
 * to a real-looking host ("example.com", "https://instagram.com/salon"). Text
 * with spaces, a host without a dot and any other scheme are refused, so what
 * is saved is what `safeExternalUrl` links to. Empty is not a link: callers
 * that allow no link check for that first.
 */
export function isExternalUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const href = safeExternalUrl(trimmed);
  if (!href) return false;

  const { hostname, username, password } = new URL(href);
  if (username || password) return false; // "https://bank.com@evil.com" hides where it goes
  const labels = hostname.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => HOST_LABEL.test(label)) &&
    TOP_LEVEL_DOMAIN.test(labels[labels.length - 1]!)
  );
}

/** Whether a link field can be saved as is: empty (no link), or `isExternalUrl`. */
export function isEmptyOrExternalUrl(value: string | null | undefined): boolean {
  return !value?.trim() || isExternalUrl(value);
}
