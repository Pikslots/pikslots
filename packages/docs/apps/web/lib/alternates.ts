import type { Metadata } from "next"
import { locales, type Locale } from "./i18n"
import { site } from "./site"

/**
 * The canonical URL of a page and its URL in each language. `path` is the part after the
 * language, with leading and trailing slashes (the site uses trailing slashes): "/" for the
 * home page, "/docs/get-started/quick-start/" for a guide.
 */
export function getAlternates(lang: Locale, path: string): Metadata["alternates"] {
  return {
    canonical: `${site.url}/${lang}${path}`,
    languages: Object.fromEntries(locales.map((locale) => [locale, `${site.url}/${locale}${path}`])),
  }
}
