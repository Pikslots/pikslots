"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { clip, currentPage, identify, neutralPath, track } from "@/lib/analytics"
import { site } from "@/lib/site"

/* The events are listed in lib/analytics.ts. This component adds the ones that can be read
   off the page with one listener each; search and the feedback widget send their own. */

const WEBSITE_HOST = new URL(site.website).host

function areaOf(element: Element): string {
  if (element.closest('[data-slot="docs-toc"]')) return "toc"
  if (element.closest('[data-slot="docs-nav"]') || element.closest("aside")) return "sidebar"
  if (element.closest('nav[aria-label="Pagination"]')) return "pagination"
  if (element.closest("header")) return "header"
  if (element.closest("footer")) return "footer"
  if (element.closest("article")) return "content"
  return "page"
}

const theme = () => (document.documentElement.classList.contains("dark") ? "dark" : "light")

function onClick(event: MouseEvent) {
  const target = event.target as Element | null
  if (!target?.closest) return
  const page = currentPage()

  const button = target.closest("button")
  if (button) {
    if (button.matches('[data-slot="copy-button"]')) {
      const code = button.closest('[data-slot="pre"], [data-slot="code-block"]')?.querySelector("pre, code")
      const language = /language-([\w-]+)/.exec(`${code?.className ?? ""} ${code?.querySelector("code")?.className ?? ""}`)?.[1]
      track("code_copy", { page, language: language ?? "unknown" })
    } else if (button.matches("[data-theme]")) {
      track("theme_toggle", { theme: button.getAttribute("data-theme") ?? theme() })
    } else if (button.matches("[data-menu-toggle]")) {
      track("mobile_menu_open")
    } else if (button.matches('[role="tab"]')) {
      track("tab_select", { tab: clip(button.textContent ?? "", 40), page })
    } else if (button.hasAttribute("aria-expanded") && !button.hasAttribute("aria-haspopup")) {
      // React has already handled the click, so aria-expanded holds the new state.
      const open = button.getAttribute("aria-expanded") === "true"
      const label = clip(button.textContent ?? "", 60)
      if (button.closest('[data-slot="docs-nav"]')) track("nav_section_toggle", { section: label, open })
      else track("details_toggle", { label, open, page })
    }
    return
  }

  const link = target.closest("a")
  // Links with data-umami-event are recorded by Umami itself.
  if (!link || !link.href || link.hasAttribute("data-umami-event")) return

  const area = areaOf(link)
  const url = new URL(link.href, window.location.href)

  if (link.dataset.language) {
    track("language_switch", { from: document.documentElement.lang, to: link.dataset.language })
  } else if (link.dataset.track === "edit-page") {
    track("edit_page_click", { page })
  } else if (link.dataset.track === "help-translate") {
    track("help_translate_click", { page, language: document.documentElement.lang })
  } else if (link.dataset.track === "github-star") {
    track("github_star_click", { page })
  } else if (link.dataset.track === "get-help") {
    track("get_help_click", { page })
  } else if (link.dataset.track === "demo-open") {
    track("demo_open", { page, area })
  } else if (url.host !== window.location.host) {
    const to = url.host + url.pathname.replace(/\/$/, "")
    if (url.host === "github.com") track("github_click", { to, area })
    else if (url.host === WEBSITE_HOST) track("website_click", { area })
    else track("outbound_click", { to, area })
  } else if (/\/llms(-full)?\.txt$/.test(url.pathname)) {
    track("llms_click", { area })
  } else if (url.pathname === window.location.pathname && url.hash) {
    const heading = decodeURIComponent(url.hash.slice(1))
    if (area === "toc") track("toc_click", { heading, page })
    else if (link.parentElement?.matches("h1, h2, h3, h4, h5, h6")) track("heading_link_click", { heading, page })
  } else {
    const to = neutralPath(url.pathname)
    const direction = link.dataset.pagination
    if (direction) track("pagination_click", { direction, to, page })
    else if (to.replace(/\/$/, "").endsWith("/get-started/live-demo")) track("demo_click", { area, page })
    else if (area === "sidebar" || area === "header" || area === "footer") track("nav_click", { to, area })
    else if (page === "/" && to.includes("/get-started/")) track("get_started_click", { area })
    else if (page === "/reference" && to.startsWith("/reference/")) track("endpoint_open", { endpoint: to.slice("/reference/".length) })
    else track("link_click", { to, area, page })
  }
}

/** The language picker of a request sample is a <select>. */
function onChange(event: Event) {
  const select = event.target as HTMLSelectElement | null
  if (select?.tagName !== "SELECT") return
  const page = currentPage()
  track("code_sample_language", {
    language: clip(select.selectedOptions[0]?.textContent ?? select.value, 30),
    endpoint: page.startsWith("/reference/") ? page.slice("/reference/".length) : page,
  })
}

/** Text selected and copied by hand, as opposed to the copy button of a code block. */
function onCopy() {
  const length = window.getSelection()?.toString().length ?? 0
  if (length > 0) track("text_copy", { page: currentPage(), length })
}

export function Analytics() {
  const pathname = usePathname()

  // One set of listeners for the whole site.
  useEffect(() => {
    document.addEventListener("click", onClick)
    document.addEventListener("change", onChange)
    document.addEventListener("copy", onCopy)
    return () => {
      document.removeEventListener("click", onClick)
      document.removeEventListener("change", onChange)
      document.removeEventListener("copy", onCopy)
    }
  }, [])

  // Session properties, once Umami has loaded.
  useEffect(() => {
    const label = () => {
      let visitor = "new"
      try {
        if (localStorage.getItem("docs-seen") === "1") visitor = "returning"
        localStorage.setItem("docs-seen", "1")
      } catch {
        // Storage unavailable: page views and events still work.
      }
      identify({ language: document.documentElement.lang, theme: theme(), visitor })
    }
    if (document.readyState === "complete") label()
    else window.addEventListener("load", label, { once: true })
    return () => window.removeEventListener("load", label)
  }, [])

  // Per page: scroll depth (each mark once), and the pages that say something about the visit.
  useEffect(() => {
    const page = neutralPath(pathname)
    const root = document.documentElement

    if (document.querySelector("[data-not-found]")) {
      track("not_found", { path: window.location.pathname, referrer: document.referrer || "direct" })
    }
    if (document.querySelector("[data-untranslated]")) {
      track("untranslated_view", { page, language: root.lang })
    }

    const marks = [25, 50, 75, 100]
    const onScroll = () => {
      const height = root.scrollHeight - window.innerHeight
      if (height <= 0) return
      const percent = (window.scrollY / height) * 100
      while (marks.length > 0 && percent >= (marks[0] ?? 0) - 0.5) {
        track("scroll_depth", { percent: marks.shift() ?? 0, page })
      }
      if (marks.length === 0) window.removeEventListener("scroll", onScroll)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [pathname])

  return null
}
