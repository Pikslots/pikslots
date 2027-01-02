/**
 * Umami events. The Umami script itself is added in BaseLayout.astro (production builds only)
 * and records page views on its own; this file adds the events on top:
 *
 *   get_started_click   a "Get started" / "Quick start" link (to the docs) { area }
 *   docs_click          any other link to the docs site                 { to, area }
 *   github_click        any link to GitHub                              { to, area }
 *   outbound_click      any other link that leaves the site             { to, area }
 *   nav_click           a link in the header, mobile menu or footer     { to, area }
 *   link_click          any other link inside the page                  { to, area }
 *   integration_request the "Request an integration" button
 *   industry_open       a business type in the home page strip         { industry }
 *   language_switch     the language switcher                           { from, to }
 *   theme_toggle        the light/dark button                           { theme }
 *   mobile_menu_open    the mobile menu is opened
 *   command_copy        the copy button of a terminal block
 *   demo_click          a "Live demo" button or link to /demo/            { area }
 *   demo_open           "Open the live demo" on the demo card             { area }
 *   demo_copy           the demo's email or password was copied           { field }
 *   faq_open            a question is expanded                          { question }
 *   scroll_depth        the visitor scrolled past 25/50/75/100%         { percent }
 *   not_found           the 404 page was shown                          { path, referrer }
 *
 * `area` says where on the page the click happened: "header", "mobile_menu", "footer", "hero",
 * a section marked with data-area (e.g. "cta_band"), or "page".
 *
 * Each visit is also labelled with session properties (language, theme, visitor, and
 * interest once known), so reports in Umami can be filtered by segment. No personal data is
 * collected and nothing identifies an individual.
 *
 * Everything is a no-op when Umami is absent (development, or blocked by the visitor).
 */

import { site } from '@/config/site';

type EventData = Record<string, string | number | boolean>;

/** Host of the docs site, to tell its links from other outbound links. */
const DOCS_HOST = new URL(site.links.docs).host;

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: EventData) => void;
      identify: (data: EventData) => void;
    };
  }
}

const track = (event: string, data?: EventData) => {
  try {
    window.umami?.track(event, data);
  } catch {
    // Analytics must never break the page.
  }
};

const root = document.documentElement;
const locale = root.lang || 'en';

/** "/ru/features/" -> "/features/", so both languages report the same destination. */
const neutralPath = (pathname: string) =>
  locale !== 'en' && (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`))
    ? pathname.slice(locale.length + 1) || '/'
    : pathname;

const areaOf = (element: Element): string => {
  if (element.closest('#mobile-menu')) return 'mobile_menu';
  if (element.closest('header')) return 'header';
  if (element.closest('footer')) return 'footer';
  const marked = element.closest<HTMLElement>('[data-area]');
  if (marked) return marked.dataset.area!;
  if (element.closest('section')?.querySelector('h1')) return 'hero';
  return 'page';
};

/* Session properties: labels for the visit, used to segment reports. */

const theme = () => (root.classList.contains('dark') ? 'dark' : 'light');

/** What the visitor has shown interest in, from the pages they open. Kept for later visits. */
const interestOf = (path: string): string | undefined => {
  if (path.startsWith('/open-source') || path.startsWith('/contributors')) return 'developer';
  if (path.startsWith('/integrations')) return 'integrations';
  if (path.startsWith('/for/')) return path.split('/')[2] || undefined;
  return undefined;
};

const identify = () => {
  try {
    const returning = localStorage.getItem('seen') === '1';
    localStorage.setItem('seen', '1');
    const interest = interestOf(neutralPath(location.pathname));
    if (interest) localStorage.setItem('interest', interest);

    const data: EventData = {
      language: locale,
      theme: theme(),
      visitor: returning ? 'returning' : 'new',
    };
    const saved = localStorage.getItem('interest');
    if (saved) data.interest = saved;
    window.umami?.identify(data);
  } catch {
    // Storage unavailable: page views and events still work.
  }
};

/* Clicks. One listener for the whole page. */

document.addEventListener('click', (event) => {
  const target = event.target as Element | null;
  if (!target?.closest) return;

  const button = target.closest('button');
  if (button) {
    if (button.matches('[data-theme-toggle]')) track('theme_toggle', { theme: theme() });
    else if (button.matches('[data-menu-toggle]')) {
      if (button.getAttribute('aria-expanded') === 'true') track('mobile_menu_open');
    } else if (button.matches('[data-copy]')) track('command_copy');
    else if (button.matches('[data-demo-copy]'))
      track('demo_copy', { field: button.dataset.field ?? '' });
    return;
  }

  const link = target.closest('a');
  // Links with data-umami-event are recorded by Umami itself.
  if (!link || !link.href || link.hasAttribute('data-umami-event')) return;

  const area = areaOf(link);
  const url = new URL(link.href, location.href);

  if (link.hasAttribute('data-demo-open')) {
    track('demo_open', { area });
  } else if (link.dataset.language) {
    track('language_switch', { from: locale, to: link.dataset.language });
  } else if (url.host === DOCS_HOST) {
    // Setup instructions live on the docs site, so "Get started" is a link to its quick start.
    if (url.pathname.includes('/get-started/')) track('get_started_click', { area });
    else track('docs_click', { to: url.pathname.replace(/\/$/, '') || '/', area });
  } else if (url.host !== location.host) {
    const to = url.host + url.pathname.replace(/\/$/, '');
    track(url.host === 'github.com' ? 'github_click' : 'outbound_click', { to, area });
  } else if (neutralPath(url.pathname) === '/demo/') {
    track('demo_click', { area });
  } else if (url.pathname === location.pathname && url.hash) {
    // Skip link and in-page anchors: not worth an event.
  } else {
    const inChrome = area === 'header' || area === 'mobile_menu' || area === 'footer';
    track(inChrome ? 'nav_click' : 'link_click', { to: neutralPath(url.pathname), area });
  }
});

/* FAQ. "toggle" does not bubble, so it is caught on the way down. */

document.addEventListener(
  'toggle',
  (event) => {
    const details = event.target as HTMLDetailsElement;
    if (details.tagName === 'DETAILS' && details.open && details.id) {
      track('faq_open', { question: details.id });
    }
  },
  true,
);

/* Scroll depth, each mark once per page view. */

const marks = [25, 50, 75, 100];
const onScroll = () => {
  const height = root.scrollHeight - window.innerHeight;
  if (height <= 0) return;
  const percent = (window.scrollY / height) * 100;
  while (marks.length && percent >= marks[0] - 0.5) {
    track('scroll_depth', { percent: marks.shift()! });
  }
  if (!marks.length) window.removeEventListener('scroll', onScroll);
};
window.addEventListener('scroll', onScroll, { passive: true });

/* Things that are known as soon as the page and Umami have loaded. */

const onReady = () => {
  identify();
  if (document.querySelector('[data-not-found]')) {
    track('not_found', { path: location.pathname, referrer: document.referrer || 'direct' });
  }
};

if (document.readyState === 'complete') onReady();
else window.addEventListener('load', onReady);

export {};
