import type { NavItem } from "@ariadocs/core"
import { getOperationTitle, type APIOperation } from "@ariadocs/openapi"
import { getDictionary } from "./dictionary"
import { defaultLocale } from "./i18n"
import { flattenLinks, getSidebar } from "./navigation"
import { DOCS_BASE, getDocs, openapi, REFERENCE_BASE } from "./source"
import { applyRelease } from "./remark-release"
import { site } from "./site"

/* Plain-text versions of the docs for LLMs: /llms.txt (index) and /llms-full.txt (everything). English only. */

const locale = defaultLocale
const docsPrefix = `/${locale}${DOCS_BASE}`
const referencePrefix = `/${locale}${REFERENCE_BASE}`

interface Page {
  title: string
  href: string
  description?: string
  /** The MDX source without frontmatter. Only for MDX pages. */
  body?: string
  operation?: APIOperation
}

interface Section {
  title: string
  pages: Page[]
}

function toSlug(href: string): string | undefined {
  if (href === docsPrefix) return ""
  if (href.startsWith(`${docsPrefix}/`)) return href.slice(docsPrefix.length + 1)
  return undefined
}

async function toPage(item: NavItem, operations: Map<string, APIOperation>, withBody: boolean): Promise<Page> {
  const slug = toSlug(item.href)
  if (slug !== undefined) {
    const source = getDocs(locale)
    const frontmatter = await source.getFrontmatter<{ title?: string; description?: string }>({ slug })
    const body = withBody ? applyRelease(stripFrontmatter(await source.read({ slug }))) : undefined
    return { title: frontmatter.title ?? item.title, href: item.href, description: frontmatter.description, body }
  }
  const operation = operations.get(item.href)
  if (operation !== undefined) {
    return {
      title: getOperationTitle(operation),
      href: item.href,
      description: `${operation.method.toUpperCase()} ${operation.path}`,
      operation,
    }
  }
  return { title: item.title, href: item.href }
}

/** Every page in sidebar order, grouped by sidebar section. */
async function getSections(withBody: boolean): Promise<Section[]> {
  const [sidebar, api] = await Promise.all([getSidebar(locale), openapi.parse()])
  const operations = new Map(api.operations.map((operation) => [`${referencePrefix}/${operation.id}`, operation]))
  return Promise.all(
    sidebar.map(async (section) => ({
      title: section.title,
      pages: await Promise.all(flattenLinks(section.items).map((item) => toPage(item, operations, withBody))),
    }))
  )
}

function stripFrontmatter(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim()
}

/** Absolute URL. Pages end with a slash, like the exported files; `.txt` files don't. */
function url(href: string): string {
  return `${site.url}${href}${href.includes(".") || href.endsWith("/") ? "" : "/"}`
}

function header(): string {
  const dictionary = getDictionary(locale)
  return `# ${site.name} documentation\n\n> ${dictionary.meta.description}\n\nSource code: ${site.github}`
}

export async function getLlmsTxt(): Promise<string> {
  const sections = await getSections(false)
  const lines = [header(), `The full text of every page is at ${url("/llms-full.txt")}.`]
  for (const section of sections) {
    lines.push(`## ${section.title}`)
    lines.push(
      section.pages
        .map((page) => `- [${page.title}](${url(page.href)})${page.description ? `: ${page.description}` : ""}`)
        .join("\n")
    )
  }
  return `${lines.join("\n\n")}\n`
}

export async function getLlmsFullTxt(): Promise<string> {
  const sections = await getSections(true)
  const parts = [header()]
  for (const section of sections) {
    for (const page of section.pages) {
      const content = page.body ?? (page.operation !== undefined ? describeOperation(page.operation) : undefined)
      if (content === undefined) continue
      const lead = page.description !== undefined && page.operation === undefined ? `\n\n${page.description}` : ""
      parts.push(`---\n\n# ${page.title}\n\nSource: ${url(page.href)}${lead}\n\n${content}`)
    }
  }
  return `${parts.join("\n\n")}\n`
}

function describeOperation(operation: APIOperation): string {
  const lines = [`\`${operation.method.toUpperCase()} ${operation.path}\``]
  if (operation.description) lines.push(operation.description)
  if (operation.parameters.length > 0) {
    lines.push(
      "Parameters:\n\n" +
        operation.parameters
          .map(
            (parameter) =>
              `- \`${parameter.name}\` (${parameter.in}${parameter.required ? ", required" : ""})${parameter.description ? `: ${parameter.description}` : ""}`
          )
          .join("\n")
    )
  }
  if (operation.responses.length > 0) {
    lines.push(
      "Responses:\n\n" +
        operation.responses
          .map((response) => `- \`${response.status}\`${response.description ? `: ${response.description}` : ""}`)
          .join("\n")
    )
  }
  return lines.join("\n\n")
}
