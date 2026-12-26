import { Children, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react"
import Link from "next/link"
import { ArrowUpRight, Info, Lightbulb, ShieldAlert, TriangleAlert } from "lucide-react"
import { cn, MethodBadge } from "@ariadocs/components"
import { isExternalUrl } from "@ariadocs/core"
import { localizeHref, type Locale } from "@/lib/i18n"
import { Icon } from "./icon"

/* The building blocks MDX pages use besides plain Markdown. Text always comes from the page, so a
   translated page translates them too. Internal links are written without a language code
   ("/docs/quick-start") and get the page's language here. */

const CALLOUTS = {
  info: { icon: Info, bar: "bg-[var(--brand)]", tint: "text-[var(--brand)]" },
  tip: { icon: Lightbulb, bar: "bg-emerald-500", tint: "text-emerald-600 dark:text-emerald-400" },
  warning: { icon: TriangleAlert, bar: "bg-[var(--amber)]", tint: "text-amber-600 dark:text-[var(--amber)]" },
  danger: { icon: ShieldAlert, bar: "bg-red-500", tint: "text-red-600 dark:text-red-400" },
}

export function Callout({
  type = "info",
  title,
  children,
}: {
  type?: keyof typeof CALLOUTS
  title?: string
  children?: ReactNode
}) {
  const { icon: CalloutIcon, bar, tint } = CALLOUTS[type]
  return (
    <div className="not-prose relative my-6 flex gap-3 border bg-[var(--canvas)] py-3.5 pr-4 pl-5 text-sm">
      <span className={cn("absolute inset-y-0 left-0 w-[3px]", bar)} aria-hidden />
      <CalloutIcon className={cn("mt-0.5 size-4 shrink-0", tint)} />
      <div className="text-muted-foreground min-w-0 space-y-1 leading-relaxed [&_a]:font-medium [&_a]:text-[var(--brand)] [&_a]:underline [&_a]:underline-offset-4 [&_code]:border [&_code]:bg-background [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.85em] [&_strong]:text-foreground [&_strong]:font-medium">
        {title !== undefined ? <p className="text-foreground font-medium">{title}</p> : null}
        <div className="[&>p]:m-0 [&>p+p]:mt-2">{children}</div>
      </div>
    </div>
  )
}

export function createLink(locale: Locale) {
  /** Internal links use Next.js routing in the page's language; external links open in a new tab. */
  return function MdxLink({ href = "", ...props }: ComponentProps<"a">) {
    if (isExternalUrl(href)) return <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
    if (href.startsWith("#")) return <a href={href} {...props} />
    return <Link href={localizeHref(href, locale)} {...props} />
  }
}

export function Cards({ columns = "2", children }: { columns?: "2" | "3"; children?: ReactNode }) {
  return (
    <div className={cn("not-prose my-6 grid gap-3 sm:grid-cols-2", columns === "3" && "lg:grid-cols-3")}>{children}</div>
  )
}

export function createCard(locale: Locale) {
  /** `track` names a card that has its own analytics event (see components/analytics.tsx). */
  return function Card({
    title,
    href,
    icon,
    track,
    children,
  }: {
    title: string
    href: string
    icon?: string
    track?: string
    children?: ReactNode
  }) {
    const external = isExternalUrl(href)
    const className =
      "group relative flex flex-col gap-1.5 border bg-background p-4 no-underline transition-colors hover:border-[var(--brand-line)] hover:bg-[var(--brand-soft)]"
    const body = (
      <>
        <span className="flex items-center gap-2.5">
          {icon !== undefined ? (
            <span className="flex size-7 shrink-0 items-center justify-center border bg-[var(--canvas)] text-[var(--brand)] group-hover:border-[var(--brand-line)]">
              <Icon name={icon} className="size-3.5" />
            </span>
          ) : null}
          <span className="text-foreground text-sm font-medium">{title}</span>
          <ArrowUpRight className="text-muted-foreground ml-auto size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        {children !== undefined ? <span className="text-muted-foreground text-[13px] leading-relaxed">{children}</span> : null}
      </>
    )
    return external ? (
      <a href={href} target="_blank" rel="noopener noreferrer" data-track={track} className={className}>
        {body}
      </a>
    ) : (
      <Link href={localizeHref(href, locale)} data-track={track} className={className}>
        {body}
      </Link>
    )
  }
}

/** A numbered procedure. Each `<Step title="...">` holds ordinary Markdown. */
export function Steps({ children }: { children?: ReactNode }) {
  const steps = Children.toArray(children).filter(isValidElement) as ReactElement<{ title: string; children?: ReactNode }>[]
  return (
    <ol className="my-8 list-none space-y-0 pl-0">
      {steps.map((step, index) => (
        <li key={index} className="relative m-0 pb-8 pl-12 last:pb-0">
          {index < steps.length - 1 ? <span className="bg-border absolute top-8 bottom-0 left-[15px] w-px" aria-hidden /> : null}
          <span className="absolute top-0 left-0 flex size-8 items-center justify-center border border-[var(--brand-line)] bg-[var(--brand-soft)] font-mono text-xs font-semibold text-[var(--brand)]">
            {String(index + 1).padStart(2, "0")}
          </span>
          <p className="font-display text-foreground m-0 pt-1 text-[1.05rem] leading-6 font-semibold tracking-tight">{step.props.title}</p>
          <div className="mt-2 [&>:first-child]:mt-0 [&>:last-child]:mb-0">{step.props.children}</div>
        </li>
      ))}
    </ol>
  )
}

export function Step({ children }: { title: string; children?: ReactNode }) {
  return <>{children}</>
}

/** `<Endpoint method="POST" path="/users/login" />`: an endpoint as one line, optionally with a note. */
export function Endpoint({ method, path, children }: { method: string; path: string; children?: ReactNode }) {
  return (
    <div className="not-prose my-4 flex flex-wrap items-center gap-x-3 gap-y-1 border bg-[var(--canvas)] px-3.5 py-2.5">
      <MethodBadge method={method} size="sm" />
      <code className="font-mono text-[13px] font-medium break-all">{path}</code>
      {children !== undefined ? <span className="text-muted-foreground ml-auto text-[13px]">{children}</span> : null}
    </div>
  )
}

/** A small inline label: `<Badge tone="brand">Public</Badge>`. */
export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "brand" | "amber" | "green" | "red"; children?: ReactNode }) {
  const tones = {
    neutral: "border-border text-muted-foreground",
    brand: "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]",
    amber: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-[var(--amber)]",
    green: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    red: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400",
  }
  return (
    <span className={cn("inline-flex items-center border px-1.5 py-px align-middle font-mono text-[10.5px] leading-4 font-medium tracking-wide uppercase", tones[tone])}>
      {children}
    </span>
  )
}
