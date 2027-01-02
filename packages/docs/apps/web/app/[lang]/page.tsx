import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { Icon } from "@/components/icon"
import { LiveDemo } from "@/components/live-demo"
import { GitHubIcon } from "@/components/icons"
import { LanguageSwitcher } from "@/components/language-switcher"
import { Logo } from "@/components/logo"
import { SearchButton } from "@/components/search"
import { ThemeToggle } from "@/components/theme-toggle"
import { getAlternates } from "@/lib/alternates"
import { getDictionary } from "@/lib/dictionary"
import { isLocale, localizeHref } from "@/lib/i18n"
import { site } from "@/lib/site"

const QUICK_START = [
  ["git clone", "https://github.com/Pikslots/pikslots.git && cd pikslots"],
  ["bun install", ""],
  ["cp", ".env.example .env"],
  ["bun run", "docker:up"],
  ["bun run", "dev"],
] as const

const DEMO_PAGE = "/docs/get-started/live-demo"

const STACK = ["NestJS 11", "SvelteKit 2", "Svelte 5", "PostgreSQL 18", "Kysely", "Redis 8", "BullMQ", "Socket.IO", "Tailwind CSS 4", "Nx 22", "Bun 1.3"]

// Which slots of the hero backdrop are "picked" (amber) or "busy" (indigo): [column, row, kind].
// Columns are counted from the right edge, rows from the top, in 44px cells (see .slot-grid).
const SLOTS: [number, number, "picked" | "busy"][] = [
  [1, 1, "busy"], [3, 0, "busy"], [0, 3, "picked"], [5, 1, "busy"], [1, 6, "busy"], [8, 0, "busy"], [0, 8, "busy"], [2, 9, "busy"], [12, 1, "busy"],
]

type Props = { params: Promise<{ lang: string }> }

// Set here, not in the layout, so other pages don't inherit the home page's URL.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang)) return {}
  return { alternates: getAlternates(lang, "/") }
}

export default async function HomePage({ params }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  const dictionary = getDictionary(lang)
  const t = dictionary.home
  const l = (path: string) => localizeHref(path, lang)

  const cards = [
    { ...t.cards.quickStart, href: "/docs/get-started/quick-start", icon: "rocket" },
    { ...t.cards.architecture, href: "/docs/architecture/overview", icon: "layers" },
    { ...t.cards.backend, href: "/docs/backend/overview", icon: "server" },
    { ...t.cards.frontend, href: "/docs/frontend/overview", icon: "monitor" },
    { ...t.cards.reference, href: "/reference", icon: "braces" },
    { ...t.cards.database, href: "/docs/reference/database-schema", icon: "database" },
    { ...t.cards.feature, href: "/docs/guides/adding-a-feature", icon: "workflow" },
    { ...t.cards.deployment, href: "/docs/guides/deployment", icon: "container" },
  ]
  const principles = [
    { ...t.principles.clean, icon: "boxes" },
    { ...t.principles.result, icon: "shield" },
    { ...t.principles.tenant, icon: "building" },
    { ...t.principles.typed, icon: "cable" },
  ]

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/85 sticky top-0 z-30 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-5 sm:px-8">
          <Link href={l("/")} aria-label={dictionary.nav.home} className="mr-auto flex">
            <Logo label={dictionary.nav.docs} />
          </Link>
          <nav className="text-muted-foreground mr-2 hidden items-center gap-5 text-sm md:flex">
            <Link href={l("/docs")} className="hover:text-foreground transition-colors">{dictionary.nav.guides}</Link>
            <Link href={l("/reference")} className="hover:text-foreground transition-colors">{dictionary.nav.apiReference}</Link>
            <Link href={l(DEMO_PAGE)} className="hover:text-foreground inline-flex items-center gap-1.5 transition-colors">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
              {dictionary.nav.liveDemo}
            </Link>
            <a href={site.website} className="hover:text-foreground transition-colors">{dictionary.nav.website}</a>
          </nav>
          <SearchButton className="hidden w-52 sm:flex" />
          <SearchButton compact className="sm:hidden" />
          <LanguageSwitcher className="hidden sm:flex" />
          <a
            href={site.github}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={dictionary.nav.github}
            className="text-muted-foreground hover:text-foreground inline-flex size-9 items-center justify-center transition-colors"
          >
            <GitHubIcon />
          </a>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b">
          <div className="slot-grid absolute inset-0" aria-hidden />
          <div className="absolute inset-0 hidden lg:block" aria-hidden>
            {SLOTS.map(([column, row, kind], index) => (
              <span
                key={index}
                className={`animate-slot-pulse absolute size-[43px] ${kind === "picked" ? "bg-[var(--amber)]" : "bg-[var(--brand)]/25"}`}
                style={{ right: column * 44, top: row * 44 + 1, animationDelay: `${index * 0.55}s` }}
              />
            ))}
          </div>
          <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:py-24">
            <div>
              <p className="flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.16em] text-[var(--brand)] uppercase">
                <span className="size-1.5 bg-[var(--amber)]" aria-hidden />
                {t.eyebrow}
              </p>
              <h1 className="font-display mt-5 text-5xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-6xl">
                {t.title}
              </h1>
              <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed text-pretty">{t.lead}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href={l("/docs/get-started/quick-start")}
                  className="bg-primary text-primary-foreground group inline-flex h-11 items-center gap-2 px-5 text-sm font-medium transition-colors hover:bg-[var(--brand-800)]"
                >
                  {t.primaryCta}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href={l("/docs/architecture/overview")}
                  className="bg-background inline-flex h-11 items-center gap-2 border px-5 text-sm font-medium transition-colors hover:border-[var(--brand-line)] hover:bg-[var(--brand-soft)]"
                >
                  {t.secondaryCta}
                </Link>
              </div>
            </div>

            {/* Terminal */}
            <div className="self-center border border-white/10 bg-[var(--night)] text-white shadow-[0_24px_48px_-16px_oklch(0.257_0.09_281.288/0.45)]">
              <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
                <span className="size-2 bg-[var(--amber)]" aria-hidden />
                <span className="font-mono text-[11px] tracking-wide text-white/60">{t.terminalTitle}</span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-7">
                {QUICK_START.map(([command, rest], index) => (
                  <div key={index}>
                    <span className="text-white/35 select-none">$ </span>
                    <span className="text-[var(--brand-300)]">{command}</span>
                    {rest !== "" ? <span className="text-white/90"> {rest}</span> : null}
                  </div>
                ))}
                <div className="mt-2 text-white/45">
                  <span className="text-[var(--amber)]">→</span> localhost:5173 <span className="text-white/25">·</span> localhost:3000/api
                </div>
              </pre>
            </div>
          </div>
        </section>

        {/* Stack strip */}
        <section className="border-b bg-[var(--canvas)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 sm:px-8">
            <span className="text-muted-foreground font-mono text-[10.5px] font-medium tracking-[0.14em] uppercase">{t.stackTitle}</span>
            {STACK.map((item) => (
              <span key={item} className="font-mono text-[12px]">{item}</span>
            ))}
          </div>
        </section>

        {/* Live demo */}
        <section className="border-b">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
            <div>
              <p className="flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.16em] text-emerald-700 uppercase dark:text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                {t.demo.eyebrow}
              </p>
              <h2 className="font-display mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t.demo.title}</h2>
              <p className="text-muted-foreground mt-4 max-w-lg leading-relaxed text-pretty">{t.demo.lead}</p>
              <Link
                href={l(DEMO_PAGE)}
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--brand)] underline-offset-4 hover:underline"
              >
                {t.demo.guide}
                <ArrowRight className="size-4" />
              </Link>
            </div>
            <LiveDemo className="my-0" />
          </div>
        </section>

        {/* Start here */}
        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
          <h2 className="font-display text-3xl font-semibold tracking-tight">{t.startTitle}</h2>
          <p className="text-muted-foreground mt-2">{t.startLead}</p>
          <div className="mt-8 grid gap-px border bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => (
              <Link
                key={card.href}
                href={l(card.href)}
                className="group bg-background relative flex flex-col p-5 transition-colors hover:bg-[var(--brand-soft)]"
              >
                <span className="flex size-9 items-center justify-center border bg-[var(--canvas)] text-[var(--brand)] transition-colors group-hover:border-[var(--brand-line)]">
                  <Icon name={card.icon} className="size-4" />
                </span>
                <span className="mt-4 flex items-center gap-1.5 font-medium">
                  {card.title}
                  <ArrowUpRight className="text-muted-foreground size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{card.body}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Principles */}
        <section className="border-t bg-[var(--canvas)]">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
            <h2 className="font-display text-3xl font-semibold tracking-tight">{t.principlesTitle}</h2>
            <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {principles.map((principle) => (
                <div key={principle.title} className="border-t-2 border-[var(--brand)] pt-4">
                  <Icon name={principle.icon} className="size-5 text-[var(--brand)]" />
                  <h3 className="mt-3 font-medium">{principle.title}</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{principle.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="text-muted-foreground mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-[13px] sm:px-8">
          <span>{t.footerBuilt}</span>
          <span className="flex items-center gap-5">
            <a href="/llms.txt" className="hover:text-foreground transition-colors">{t.footerLlms}</a>
            <a href={site.github} target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">{dictionary.nav.github}</a>
            <a href={site.website} className="hover:text-foreground transition-colors">{dictionary.nav.website}</a>
          </span>
        </div>
      </footer>
    </div>
  )
}
