import type { Metadata, Viewport } from "next"
import { Bricolage_Grotesque, Fira_Code, Inter, Roboto } from "next/font/google"
import { notFound } from "next/navigation"
import { Analytics } from "@/components/analytics"
import { I18nProvider } from "@/components/i18n-provider"
import { Providers } from "@/components/providers"
import { SearchProvider } from "@/components/search"
import { getDictionary } from "@/lib/dictionary"
import { isLocale, locales } from "@/lib/i18n"
import { site } from "@/lib/site"
import "@workspace/ui/globals.css"
import "@ariadocs/components/styles.css"
import "../site.css"

// The same families as the marketing site. Inter and Fira Code include Cyrillic for Russian;
// Bricolage Grotesque does not, so site.css sets Russian headings in Inter.
const sans = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-sans" })
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" })
const mono = Fira_Code({ subsets: ["latin", "cyrillic"], variable: "--font-mono" })
// Only for the wordmark, which is drawn in Roboto Bold like the product's logo.
const logo = Roboto({ subsets: ["latin"], weight: "700", variable: "--font-logo" })

// Analytics are left out of development, so local work never shows up in the reports.
const analytics = process.env.NODE_ENV === "production" && site.analytics.websiteId !== "" ? site.analytics : undefined

type Props = { children: React.ReactNode; params: Promise<{ lang: string }> }

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }))
}

// Only the languages above exist; anything else is a 404.
export const dynamicParams = false

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0c10" },
  ],
}

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang)) return {}
  const dictionary = getDictionary(lang)
  const image = { url: `${site.url}/og.png`, width: 1200, height: 630, alt: `${site.name}: ${dictionary.meta.tagline}` } // The marketing site's banner, cropped to 1200x630 from the top like its own social card.
  return {
    metadataBase: new URL(site.url),
    title: { default: dictionary.meta.title, template: `%s · ${dictionary.meta.title}` },
    description: dictionary.meta.description,
    openGraph: { siteName: dictionary.meta.title, locale: lang, type: "website", images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
  }
}

export default async function RootLayout({ children, params }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const dictionary = getDictionary(lang)

  return (
    <html lang={lang} suppressHydrationWarning className={`${sans.variable} ${display.variable} ${mono.variable} ${logo.variable}`}>
      {analytics !== undefined ? (
        <head>
          <script defer src={analytics.src} data-website-id={analytics.websiteId} data-domains={analytics.domains} />
        </head>
      ) : null}
      <body className="bg-background text-foreground min-h-dvh font-sans antialiased">
        <Analytics />
        <Providers>
          <I18nProvider locale={lang} dictionary={dictionary}>
            <SearchProvider src={`/${lang}/search.json`}>{children}</SearchProvider>
          </I18nProvider>
        </Providers>
      </body>
    </html>
  )
}
