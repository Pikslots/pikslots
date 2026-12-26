import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getOperationTitle, type APIOperation } from "@ariadocs/openapi"
import { OpenAPI } from "@ariadocs/components"
import { PageNav } from "@/components/page-footer"
import { getAlternates } from "@/lib/alternates"
import { getDictionary } from "@/lib/dictionary"
import { isLocale, locales } from "@/lib/i18n"
import { openapi, REFERENCE_BASE } from "@/lib/source"

type Props = { params: Promise<{ lang: string; operation: string }> }

export default async function OperationPage({ params }: Props) {
  const { lang, operation: id } = await params
  if (!isLocale(lang)) notFound()
  const dictionary = getDictionary(lang)
  const base = `/${lang}${REFERENCE_BASE}`
  const api = await openapi.parse()
  // Sidebar order: by tag, then operation.
  const ordered = api.tags.flatMap((tag) => tag.operations)
  const index = ordered.findIndex((operation) => operation.id === id)
  const operation = ordered[index]
  if (operation === undefined) notFound()

  const link = (target?: APIOperation) =>
    target === undefined ? undefined : { title: getOperationTitle(target), href: `${base}/${target.id}` }

  return (
    <div className="mx-auto max-w-[76rem] px-5 pt-10 pb-24 sm:px-10 lg:pt-14">
      <OpenAPI.Operation operation={operation} headingLevel={1} />
      <div className="max-w-3xl">
        <PageNav
          previous={link(ordered[index - 1])}
          next={link(ordered[index + 1])}
          labels={{ previous: dictionary.page.previous, next: dictionary.page.next }}
        />
      </div>
    </div>
  )
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, operation: id } = await params
  const operation = await openapi.getOperation(id)
  return operation === undefined || !isLocale(lang)
    ? {}
    : {
        title: getOperationTitle(operation),
        description: operation.description?.split("\n")[0],
        alternates: getAlternates(lang, `${REFERENCE_BASE}/${operation.id}/`),
      }
}

export async function generateStaticParams() {
  const paths = await openapi.getPagePaths()
  return locales.flatMap((lang) => paths.map((path) => ({ lang, operation: path.slice(1) })))
}

export const dynamicParams = false
