import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { OpenAPI } from "@ariadocs/components"
import { getAlternates } from "@/lib/alternates"
import { getDictionary } from "@/lib/dictionary"
import { isLocale } from "@/lib/i18n"
import { openapi, REFERENCE_BASE } from "@/lib/source"

type Props = { params: Promise<{ lang: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return isLocale(lang)
    ? { title: getDictionary(lang).reference.schemas, alternates: getAlternates(lang, `${REFERENCE_BASE}/schemas/`) }
    : {}
}

export default async function SchemasPage({ params }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const t = getDictionary(lang).reference
  const api = await openapi.parse()

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 pb-24 sm:px-10 lg:pt-14">
      <h1 className="font-display text-[2rem] leading-tight font-semibold tracking-tight">{t.schemas}</h1>
      <p className="text-muted-foreground mt-3 text-lg">{t.schemasLead}</p>
      <div className="mt-10 divide-y border-y">
        {Object.entries(api.schemas).map(([name, schema]) => (
          <section key={name} className="py-6">
            <OpenAPI.Schema schema={schema} name={name}>
              <OpenAPI.Schema.Title id={name} className="mb-2" />
              <OpenAPI.Schema.Description />
              <OpenAPI.Schema.Properties mode="response" />
            </OpenAPI.Schema>
          </section>
        ))}
      </div>
    </div>
  )
}
