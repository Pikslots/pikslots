import type { Metadata } from "next"
import { Inter, Roboto } from "next/font/google"
import { Wordmark } from "@/components/logo"
import { getDictionary } from "@/lib/dictionary"
import { defaultLocale } from "@/lib/i18n"
import { site } from "@/lib/site"
import "@workspace/ui/globals.css"
import "./site.css"

/* The 404 page for URLs that match no route, exported as 404.html and served by the static
   server for every unknown path. It is its own document (no layout above it), in English,
   and follows the device's light or dark setting. */

const sans = Inter({ subsets: ["latin"], variable: "--font-sans" })
const logo = Roboto({ subsets: ["latin"], weight: "700", variable: "--font-logo" })

const t = getDictionary(defaultLocale)
const analytics = process.env.NODE_ENV === "production" && site.analytics.websiteId !== "" ? site.analytics : undefined

export const metadata: Metadata = {
  title: `${t.notFound.title} · ${t.meta.title}`,
  robots: { index: false },
}

// Dark mode before first paint, and the not_found event once Umami has loaded.
const script = `(function () {
  if (matchMedia("(prefers-color-scheme: dark)").matches) document.documentElement.classList.add("dark");
  addEventListener("load", function () {
    try { window.umami && window.umami.track("not_found", { path: location.pathname, referrer: document.referrer || "direct" }); } catch (e) {}
  });
})();`

export default function GlobalNotFound() {
  return (
    <html lang={defaultLocale} className={`${sans.variable} ${logo.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: script }} />
        {analytics !== undefined ? <script defer src={analytics.src} data-website-id={analytics.websiteId} data-domains={analytics.domains} /> : null}
      </head>
      <body className="bg-background text-foreground font-sans antialiased">
        <main data-not-found className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
          <a href={`/${defaultLocale}/`} aria-label={t.nav.home}>
            <Wordmark className="text-3xl" />
          </a>
          <p className="mt-10 flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.14em] text-[var(--brand)] uppercase">
            <span className="size-1.5 bg-[var(--amber)]" aria-hidden />
            {t.notFound.code}
          </p>
          <h1 className="font-display mt-4 text-4xl font-semibold tracking-tight">{t.notFound.title}</h1>
          <p className="text-muted-foreground mt-3">{t.notFound.description}</p>
          <a href={`/${defaultLocale}/docs/`} className="bg-primary text-primary-foreground mt-8 px-4 py-2 text-sm font-medium">
            {t.notFound.back}
          </a>
        </main>
      </body>
    </html>
  )
}
