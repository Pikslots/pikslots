import type { Metadata } from "next"
import { notFound } from "next/navigation"
import type { NavItem } from "@ariadocs/core"
import { isMdxNotFound } from "@ariadocs/mdx"
import { MdxPage } from "@/components/mdx-page"
import { getAlternates } from "./alternates"
import { getDictionary } from "./dictionary"
import { defaultLocale, isLocale, locales, type Locale } from "./i18n"
import { getEditUrl, getNeighbours, getSidebar } from "./navigation"
import { DOCS_BASE, getDocs, hasContent } from "./source"

interface Frontmatter {
  title?: string
  description?: string
}

export type MdxRouteProps = { params: Promise<{ lang: string; slug?: string[] }> }

/** The languages to try for a page, in order: the requested one, then English. */
function candidates(locale: Locale): Locale[] {
  return locale === defaultLocale || !hasContent(locale) ? [defaultLocale] : [locale, defaultLocale]
}

/** Runs `read` against each candidate language and returns the first that has the page. */
async function resolve<T>(locale: Locale, read: (source: Locale) => Promise<T>): Promise<{ value: T; source: Locale }> {
  let missing: unknown
  for (const source of candidates(locale)) {
    try {
      return { value: await read(source), source }
    } catch (error) {
      if (!isMdxNotFound(error)) throw error
      missing = error
    }
  }
  throw missing
}

function findSection(sidebar: NavItem[], href: string): string | undefined {
  const contains = (item: NavItem): boolean => item.href === href || item.items.some(contains)
  return sidebar.find((section) => section.items.some(contains))?.title
}

/** page / generateMetadata / generateStaticParams for `/[lang]/docs/[[...slug]]`. */
export function createMdxRoute() {
  async function Page({ params }: MdxRouteProps) {
    const { lang, slug: segments = [] } = await params
    if (!isLocale(lang)) notFound()
    const slug = segments.join("/")
    const base = `/${lang}${DOCS_BASE}`
    const href = segments.length === 0 ? base : `${base}/${slug}`

    try {
      const { value, source } = await resolve(lang, async (candidate) => {
        const docs = getDocs(candidate)
        const frontmatter = await docs.getFrontmatter<Frontmatter>({ slug })
        const { MDX, toc } = await docs.parse({ slug })
        return { frontmatter, MDX, toc }
      })
      const sidebar = await getSidebar(lang)
      const { previous, next } = getNeighbours(sidebar, href)

      return (
        <MdxPage
          title={value.frontmatter.title}
          description={value.frontmatter.description}
          section={findSection(sidebar, href)}
          toc={value.toc}
          editUrl={getEditUrl(source, slug)}
          previous={previous}
          next={next}
          untranslated={source !== lang}
          dictionary={getDictionary(lang)}
        >
          {value.MDX}
        </MdxPage>
      )
    } catch (error) {
      if (isMdxNotFound(error)) notFound()
      throw error
    }
  }

  async function generateMetadata({ params }: MdxRouteProps): Promise<Metadata> {
    const { lang, slug: segments = [] } = await params
    if (!isLocale(lang)) return {}
    const slug = segments.join("/")
    const path = `${DOCS_BASE}/${slug === "" ? "" : `${slug}/`}`
    try {
      const { value } = await resolve(lang, (candidate) => getDocs(candidate).getFrontmatter<Frontmatter>({ slug }))
      return {
        title: value.title,
        description: value.description,
        alternates: getAlternates(lang, path),
      }
    } catch {
      return {}
    }
  }

  /** Every English page, once per language: untranslated pages still get a URL. */
  async function generateStaticParams() {
    const paths = await getDocs(defaultLocale).getPagePaths()
    return locales.flatMap((lang) => paths.map((path) => ({ lang, slug: path.split("/").filter(Boolean) })))
  }

  return { Page, generateMetadata, generateStaticParams }
}
