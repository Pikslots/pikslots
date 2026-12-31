import type { Business } from '@pikslots/domain';
import { formatIsoInTimezone } from '@pikslots/datetime';

/** How one business's emails write dates, times and money. */
export interface EmailFormat {
  timeZone: string; // IANA, where the business is
  locale: string; // BCP 47, e.g. "en-US" or "ru"
  timeFormat: '12 hours' | '24 hours';
}

/** Customers read the booking page's language, the team reads the app's. */
export type EmailAudience = 'customer' | 'team';

export function emailFormatOf(
  business: Business,
  audience: EmailAudience,
): EmailFormat {
  const language =
    audience === 'customer'
      ? business.bookingCustomization.language
      : business.locationDetails.language;

  return {
    timeZone: business.locationDetails.timeZone,
    locale: toLocale(language),
    timeFormat: business.bookingCustomization.timeFormat,
  };
}

/** e.g. "December 29, 2026". */
export function formatEmailDate(iso: string, format: EmailFormat): string {
  return formatIsoInTimezone(iso, format.timeZone, 'DDD', format.locale);
}

/** e.g. "3:00 PM", or "15:00" for a business on the 24-hour clock. */
export function formatEmailTime(iso: string, format: EmailFormat): string {
  return formatIsoInTimezone(
    iso,
    format.timeZone,
    format.timeFormat === '24 hours' ? 'HH:mm' : 'h:mm a',
    format.locale,
  );
}

/** e.g. "3:00 PM – 3:30 PM (EST)". The zone is the one in force at the start. */
export function formatEmailTimeRange(
  range: { bookingStartTime: string; bookingEndTime: string },
  format: EmailFormat,
): string {
  const start = formatEmailTime(range.bookingStartTime, format);
  const end = formatEmailTime(range.bookingEndTime, format);
  return `${start} – ${end} (${zoneLabel(range.bookingStartTime, format)})`;
}

/** e.g. "December 29, 2026, 3:00 PM – 3:30 PM (EST)". */
export function formatEmailDateTimeRange(
  range: { bookingStartTime: string; bookingEndTime: string },
  format: EmailFormat,
): string {
  return `${formatEmailDate(range.bookingStartTime, format)}, ${formatEmailTimeRange(range, format)}`;
}

/** e.g. "December 29, 2026, 3:00 PM (EST)". */
export function formatEmailDateTime(iso: string, format: EmailFormat): string {
  return `${formatEmailDate(iso, format)}, ${formatEmailTime(iso, format)} (${zoneLabel(iso, format)})`;
}

/**
 * e.g. "$30.00". `amount` is in major units, as a number or a decimal string.
 * A currency code `Intl` doesn't know is written after the amount instead.
 */
export function formatEmailMoney(
  amount: number | string,
  currency: string,
  locale: string,
): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${amount} ${currency}`;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol', // "₽800.00", not "RUB 800.00", where the locale has no sign of its own for the currency
    }).format(value);
  } catch {
    return `${amount} ${currency}`;
  }
}

/** Short zone name where there is one ("EST"), the offset otherwise ("GMT+5"). */
function zoneLabel(iso: string, format: EmailFormat): string {
  return formatIsoInTimezone(iso, format.timeZone, 'ZZZZ', format.locale);
}

/** The business's language as an `Intl` locale. Plain English is written the US way, as the app does. */
function toLocale(language: string): string {
  if (!language || language === 'en') return 'en-US';
  try {
    return Intl.getCanonicalLocales(language)[0] ?? 'en-US';
  } catch {
    return 'en-US';
  }
}
