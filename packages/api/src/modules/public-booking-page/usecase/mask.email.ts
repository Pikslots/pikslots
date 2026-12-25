/**
 * Hides most of an address so the manage page can say where the code went
 * without showing the whole email to anyone holding the link,
 * e.g. "jane.doe@example.com" → "ja***@example.com".
 */
export function maskEmail(email: string): string {
  const [local, domain] = email.trim().split('@');
  if (!local || !domain) return '';
  const shown = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${shown}***@${domain}`;
}
