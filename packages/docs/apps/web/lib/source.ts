import fs from "node:fs"
import path from "node:path"
import { createDocs, type DocsInstance } from "@ariadocs/mdx"
import {
  rehypeAutolinkHeadings,
  rehypeCodeRaw,
  rehypeCodeTitles,
  rehypePrism,
  rehypeSlug,
  remarkGfm,
} from "@ariadocs/mdx/plugins"
import { createOpenAPI } from "@ariadocs/openapi"
import { getMdxComponents } from "@/components/mdx"
import type { Locale } from "./i18n"
import { remarkRelease } from "./remark-release"

/** URL prefix of the MDX pages, after the language code: `/en/docs/...`. */
export const DOCS_BASE = "/docs"
/** URL prefix of the API reference: `/en/reference/...`. */
export const REFERENCE_BASE = "/reference"

/** Where a language's pages live: `contents/en`, `contents/ru`, ... */
export function contentDir(locale: Locale): string {
  return `contents/${locale}`
}

/** True once `contents/<locale>/` exists. A language can be switched on before any page is translated. */
export function hasContent(locale: Locale): boolean {
  return fs.existsSync(path.join(/* turbopackIgnore: true */ process.cwd(), contentDir(locale)))
}

const instances = new Map<Locale, DocsInstance>()

/** The MDX pages of one language. Each language has its own instance, so nothing has to be filtered. */
export function getDocs(locale: Locale): DocsInstance {
  let instance = instances.get(locale)
  if (instance === undefined) {
    instance = createDocs({
      contentDir: contentDir(locale),
      remarkPlugins: [remarkGfm, remarkRelease],
      rehypePlugins: [
        rehypeSlug,
        [rehypeAutolinkHeadings, { behavior: "wrap" }],
        rehypeCodeTitles,
        rehypePrism,
        rehypeCodeRaw,
      ],
      // Diagrams read their labels from the language's dictionary.
      components: getMdxComponents(locale),
    })
    instances.set(locale, instance)
  }
  return instance
}

/**
 * The REST API, from a snapshot of the spec the API serves at `/api-json`.
 * Refresh it with `bun run openapi:sync` (see scripts/sync-openapi.mjs).
 */
export const openapi = createOpenAPI({
  source: "contents/openapi/pikslots.json",
  // The source is a trusted file in this repo; never fetch or read anything else.
  allowRemote: false,
})
