import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getOperationTitle } from "@ariadocs/openapi"
import { MethodBadge, OpenAPI } from "@ariadocs/components"
import { PageNav } from "@/components/page-footer"
import { getAlternates } from "@/lib/alternates"
import { format, getDictionary } from "@/lib/dictionary"
import { isLocale } from "@/lib/i18n"
import { openapi, REFERENCE_BASE } from "@/lib/source"

type Props = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return isLocale(lang) ? { alternates: getAlternates(lang, `${REFERENCE_BASE}/`) } : {}
}

export default async function ReferenceOverview({ params }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const dictionary = getDictionary(lang)
  const t = dictionary.reference
  const base = `/${lang}${REFERENCE_BASE}`
  const api = await openapi.parse()
  const first = api.tags[0]?.operations[0]

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 pb-24 sm:px-10 lg:pt-14">
      <p className="mb-3 flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.14em] text-[var(--brand)] uppercase">
        <span className="size-1.5 bg-[var(--amber)]" aria-hidden />
        {t.title}
      </p>
      <OpenAPI.Info />

      <div className="mt-8 border bg-[var(--canvas)] p-4 text-sm">
        <p className="font-medium">{t.authTitle}</p>
        <p className="text-muted-foreground mt-1 leading-relaxed">{t.authBody}</p>
      </div>
      <p className="text-muted-foreground mt-4 text-[13px]">
        {t.generatedNote} <code className="border bg-[var(--canvas)] px-1 py-px font-mono text-xs">bun run openapi:sync</code>.
      </p>

      <div className="mt-12 space-y-12">
        {api.tags.map((tag) => (
          <section key={tag.id} id={tag.id} className="scroll-mt-20">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-display text-xl font-semibold tracking-tight">
                <a href={`#${tag.id}`} className="hover:underline hover:underline-offset-4">
                  {tag.title}
                </a>
              </h2>
              <span className="text-muted-foreground shrink-0 font-mono text-[11px]">
                {format(t.endpoints, { count: tag.operations.length })}
              </span>
            </div>
            <OpenAPI.Markdown className="mt-1">{tag.description}</OpenAPI.Markdown>
            <ul className="mt-4 divide-y border-y">
              {tag.operations.map((operation) => (
                <li key={operation.id}>
                  <Link
                    href={`${base}/${operation.id}`}
                    className="flex items-baseline gap-3 px-1 py-2.5 transition-colors hover:bg-[var(--brand-soft)]"
                  >
                    <span className="w-14 shrink-0">
                      <MethodBadge method={operation.method} size="sm" variant="text" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{getOperationTitle(operation)}</span>
                    <code className="text-muted-foreground hidden truncate font-mono text-xs sm:block">{operation.path}</code>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <PageNav
        next={first === undefined ? undefined : { title: getOperationTitle(first), href: `${base}/${first.id}` }}
        labels={{ previous: dictionary.page.previous, next: dictionary.page.next }}
      />
    </div>
  )
}
