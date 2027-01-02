/**
 * Umami events. The Umami script is added in app/[lang]/layout.tsx (production builds only)
 * and records page views on its own, including in-app navigation. `components/analytics.tsx`
 * and a few components add the events below on top.
 *
 * Reading
 *   scroll_depth          the reader scrolled past 25/50/75/100% of a page     { percent, page }
 *   page_feedback         "Was this page helpful?" was answered                { page, helpful }
 *   text_copy             text was selected and copied from a page             { page, length }
 *   code_copy             the copy button of a code block                      { page, language }
 *   untranslated_view     a page was shown in English for lack of a translation { page, language }
 *   not_found             the 404 page was shown                               { path, referrer }
 *
 * Finding things
 *   search_open           the search dialog was opened                         { source, page }
 *   search_query          the reader paused on a query                         { query, results }
 *   search_no_results     …and it matched nothing                              { query }
 *   search_select         a search result was opened                           { query, to, kind, position }
 *   nav_click             a link in the sidebar, header or footer              { to, area }
 *   nav_section_toggle    a collapsible sidebar section was opened or closed   { section, open }
 *   toc_click             a link in "On this page"                             { heading, page }
 *   heading_link_click    a heading's own anchor link                          { heading, page }
 *   pagination_click      Previous / Next at the end of a page                 { direction, to, page }
 *   link_click            any other internal link                              { to, area, page }
 *   get_started_click     a link to the quick start from the home page         { area }
 *
 * API reference
 *   endpoint_open         an endpoint was opened from the reference overview   { endpoint }
 *   code_sample_language  the language of a request sample was changed         { language, endpoint }
 *   tab_select            a tab was chosen (code tabs, response statuses)      { tab, page }
 *   details_toggle        a response body or nested schema was expanded        { label, open, page }
 *
 * Leaving and settings
 *   github_click          any link to GitHub                                   { to, area }
 *   edit_page_click       "Edit on GitHub"                                     { page }
 *   help_translate_click  "Help translate it" on an untranslated page          { page, language }
 *   github_star_click     the "Star on GitHub" card at the end of a guide       { page }
 *   get_help_click        the "Get help" card at the end of a guide             { page }
 *   website_click         a link to the marketing site                         { area }
 *   demo_click            a link to the live demo page                         { area, page }
 *   demo_open             "Open the live demo" on a demo card                  { page, area }
 *   demo_copy             the demo's email or password was copied              { field }
 *   llms_click            a link to llms.txt                                   { area }
 *   outbound_click        any other link that leaves the docs                  { to, area }
 *   theme_toggle          the light/dark switch                                { theme }
 *   language_switch       the language switcher                                { from, to }
 *   mobile_menu_open      the mobile navigation was opened
 *
 * `page` and `to` are paths without the language code ("/docs/get-started/quick-start"), so
 * every language reports the same page. `area` says where the click happened: "sidebar",
 * "header", "footer", "toc", "pagination", "content" or "page".
 *
 * Each visit is also labelled with session properties (language, theme, visitor), so reports
 * can be filtered by segment. No personal data is collected and nothing identifies an
 * individual. Search queries are shortened and recorded as typed.
 *
 * Everything is a no-op when Umami is absent (development, or blocked by the reader).
 */
import { splitLocale } from "./i18n"

export type EventData = Record<string, string | number | boolean>

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: EventData) => void
      identify: (data: EventData) => void
    }
  }
}

export function track(event: string, data?: EventData): void {
  try {
    window.umami?.track(event, data)
  } catch {
    // Analytics must never break the page.
  }
}

export function identify(data: EventData): void {
  try {
    window.umami?.identify(data)
  } catch {
    // Analytics must never break the page.
  }
}

/** "/ru/docs/quick-start/" → "/docs/quick-start", so both languages report the same page. */
export function neutralPath(pathname: string): string {
  const { path } = splitLocale(pathname)
  return path.length > 1 ? path.replace(/\/+$/, "") : "/"
}

/** The current page, without its language code. */
export function currentPage(): string {
  return neutralPath(window.location.pathname)
}

/** Keeps event values short and free of line breaks. */
export function clip(value: string, max = 80): string {
  const text = value.replace(/\s+/g, " ").trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
