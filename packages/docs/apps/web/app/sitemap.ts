import type { MetadataRoute } from "next"
import { defaultLocale, locales } from "@/lib/i18n"
import { site } from "@/lib/site"
import { DOCS_BASE, getDocs, openapi, REFERENCE_BASE } from "@/lib/source"

export const dynamic = "force-static" // Built once at build time: the site is a static export, written to out/sitemap.xml.

/** "/get-started/quick-start" → "/get-started/quick-start/". Pages are exported with a trailing slash. */
function withSlash(path: string): string {
  return path.endsWith("/") ? path : `${path}/`
}

/**
 * Every exported page, once per language, with the other languages as alternates.
 * The lists are the ones the routes' generateStaticParams use, so the sitemap matches out/ exactly.
 * The pages without a language (`/`, `/docs/...`, `/reference/...`) only redirect and are left out.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [docs, operations] = await Promise.all([getDocs(defaultLocale).getPagePaths(), openapi.getPagePaths()])
  const paths = [
    "/",
    ...docs.map((path) => withSlash(`${DOCS_BASE}${path === "/" ? "" : path}`)),
    `${REFERENCE_BASE}/`,
    `${REFERENCE_BASE}/schemas/`,
    ...operations.map((path) => withSlash(`${REFERENCE_BASE}${path}`)),
  ]
  const url = (locale: string, path: string) => `${site.url}/${locale}${path}`

  return paths.flatMap((path) => {
    const languages = Object.fromEntries(locales.map((locale) => [locale, url(locale, path)]))
    return locales.map((locale) => ({ url: url(locale, path), alternates: { languages } }))
  })
}
