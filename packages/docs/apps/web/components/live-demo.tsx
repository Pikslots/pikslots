"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, Check, Copy, RotateCcw } from "lucide-react"
import { cn } from "@ariadocs/components"
import { track } from "@/lib/analytics"
import { site } from "@/lib/site"
import { useI18n } from "./i18n-provider"

/* The public demo's address, its shared sign-in and the notice that its data is wiped. Used on the
   home page and, as <LiveDemo />, in MDX pages. The texts are in the dictionary under "demo". */

const fill = (text: string) => text.replace(/\{hours\}/g, String(site.demo.resetHours))

function Credential({ label, value, field }: { label: string; value: string; field: "email" | "password" }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      return // Clipboard blocked: the value is still on screen to select by hand.
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1600)
    track("demo_copy", { field })
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="text-muted-foreground w-20 shrink-0 font-mono text-[10.5px] font-medium tracking-[0.14em] uppercase">
        {label}
      </span>
      <code className="min-w-0 flex-1 truncate font-mono text-[13.5px] select-all">{value}</code>
      <button
        type="button"
        onClick={copy}
        aria-label={`${t.demo.copy} ${label.toLowerCase()}`}
        className={cn(
          "inline-flex h-8 shrink-0 items-center gap-1.5 border px-2.5 text-xs font-medium transition-colors",
          copied
            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            : "bg-background text-muted-foreground hover:text-foreground hover:border-[var(--brand-line)]",
        )}
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        <span aria-live="polite">{copied ? t.demo.copied : t.demo.copy}</span>
      </button>
    </div>
  )
}

export function LiveDemo({ className }: { className?: string }) {
  const { t } = useI18n()
  const host = new URL(site.demo.url).host

  return (
    <div
      className={cn(
        "not-prose bg-background my-6 border shadow-[0_24px_48px_-24px_oklch(0.257_0.09_281.288/0.35)]",
        className,
      )}
    >
      <div className="flex items-center gap-3 border-b bg-[var(--canvas)] px-4 py-2.5">
        <span className="relative flex size-2" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        <span className="font-mono text-[10.5px] font-medium tracking-[0.14em] text-emerald-700 uppercase dark:text-emerald-400">
          {t.demo.live}
        </span>
        <span className="text-muted-foreground ml-auto truncate font-mono text-[12px]">{host}</span>
      </div>

      <div className="divide-y border-b">
        <Credential label={t.demo.email} value={site.demo.email} field="email" />
        <Credential label={t.demo.password} value={site.demo.password} field="password" />
      </div>

      <div className="relative flex gap-3 border-b bg-[var(--amber)]/8 py-3.5 pr-4 pl-5 text-sm">
        <span className="absolute inset-y-0 left-0 w-[3px] bg-[var(--amber)]" aria-hidden />
        <RotateCcw className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-[var(--amber)]" />
        <div className="leading-relaxed">
          <p className="text-foreground font-medium">{fill(t.demo.noticeTitle)}</p>
          <p className="text-muted-foreground mt-1">{fill(t.demo.noticeBody)}</p>
        </div>
      </div>

      <div className="p-4">
        <a
          href={site.demo.url}
          target="_blank"
          rel="noopener noreferrer"
          data-track="demo-open"
          className="bg-primary text-primary-foreground group flex h-11 w-full items-center justify-center gap-2 px-5 text-sm font-medium transition-colors hover:bg-[var(--brand-800)]"
        >
          {t.demo.open}
          <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </a>
      </div>
    </div>
  )
}
