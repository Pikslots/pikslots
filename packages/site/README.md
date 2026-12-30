# site

The Pikslots marketing site. Built with [Astro](https://astro.build) 7 and Tailwind CSS v4, and
shipped as fully static HTML (the only JavaScript is a few lines for the mobile menu, scroll reveal,
the copy button and the hero animation).

## Commands

Run from the repository root:

```bash
bunx nx run site:dev       # dev server at http://localhost:4321
bunx nx run site:build     # static build into packages/site/dist
bunx nx run site:preview   # serve the built site
bunx nx run site:check     # type-check .astro and .ts files
bunx nx run site:format    # prettier
bunx nx run site:screenshots   # cut the raw captures into the crops the site uses
```

The scripts run Astro on the Bun runtime (`bun --bun astro …`), so no particular Node version is
needed. `bun run build` at the root includes this package; `bun run dev` does not, so start the
site with `bunx nx run site:dev` when you work on it.

Set `SITE_URL` when building for an origin other than `https://pikslots.com`. Canonical URLs, the
sitemap, `robots.txt`, Open Graph tags and `llms.txt` are all derived from it:

```bash
SITE_URL=https://staging.pikslots.com bunx nx run site:build
```

## Where things live

```
src/
  config/site.ts        Site name, links and navigation. Start here.
  i18n/
    index.ts            Languages, the translate function and path helpers (uses i18next).
    locales/en.json     Every short text on the site, in English.
    locales/ru.json     The same keys, in Russian.
  styles/global.css     Design tokens (colors, fonts, shadows) and the few shared CSS classes.
  content.config.ts     Schemas for the content collections below.
  content/
    features/en/*.md    One file per feature   -> /features/<file-name>/
    features/ru/*.md    Its Russian version    -> /ru/features/<file-name>/
    industries/en/*.md  One file per solution  -> /for/<file-name>/
    industries/ru/*.md  Its Russian version    -> /ru/for/<file-name>/
  data/product.ts       Structured lists: capability tiles of the /features/ grid, steps, tech stack.
  data/faqs.ts          Which questions exist. Their texts are in the locale files.
  data/integrations.ts  Which integrations exist. Their texts are in the locale files.
  data/contributors.ts  The founder and contributors shown on /contributors/.
  assets/screenshots/   Product screenshots (optimized to responsive WebP at build time).
    raw/                Full-window captures from scripts/capture-screenshots.mjs.
  assets/hero-demo/     Frames of the hero animation, recorded from the app.
  assets/*-demo/        Recordings played in the /features/ and /integrations/ dialogs.
  assets/reviews/       The reviews showcase image and the captures it is made from.
  components/
    layout/             Header, footer, logo
    sections/           Page sections (hero, animated hero demo, feature showcase, CTA band, ...)
    ui/                 Small building blocks (button, icon, language switcher, terminal, ...)
    seo/Seo.astro       Every meta tag and the JSON-LD block
  lib/                  Content queries and schema.org builders
  layouts/BaseLayout.astro
  pages/[...lang]/      Every page, built once per language
  pages/                The error page, robots.txt, llms.txt and llms-full.txt
scripts/
  capture-*-demo.mjs    One script per recording (lib/demo-recorder.mjs holds the shared part)
  capture-screenshots.mjs, polish-screenshots.ts   The feature screenshots
```

## Documentation lives elsewhere

This site has no setup instructions or guides of its own. The developer documentation is a
separate site, `packages/docs`, served at `https://docs.pikslots.com`. The "Docs" link in the
header, every "Get started" and "Quick start" button, the docs panel on the home page and the
footer all point there. The URLs are in `src/config/site.ts` (`links.docs`, `links.quickStart`
and the other `docs*` entries); change `DOCS_URL` there if the docs move.

## Languages

The site is in English (at `/`) and Russian (at `/ru/`), with a language switcher in the header.
Translations use [i18next](https://www.i18next.com/).

- **Short texts** (menus, buttons, headings, section copy, FAQ) live in
  `src/i18n/locales/<language>.json`. Components read them with `t('some.key')`.
- **Long pages** (features and solutions) are Markdown files, one folder per language under
  `src/content/features` and `src/content/industries`. The file name is the page address and is
  the same in every language.

**Change a text.** Find it in `locales/en.json`, edit it, and edit the same key in `ru.json`.

**Add a text.** Add a key to both JSON files and use `{t('your.key')}` in the component. A key
missing from `ru.json` falls back to English rather than breaking the page.

**Add a language.** Add its code to `locales` and `localeNames` in `src/i18n/index.ts` and to the
sitemap setting in `astro.config.mjs`, create `locales/<code>.json`, and add a `<code>` folder
with translated files under both content collections. Pages that are not translated yet show
the English version. If the language is not written in Latin or Cyrillic letters, add its
subset to the fonts in `astro.config.mjs`.

**Links.** Write internal links in the default language (`/features/`). `Button` puts them into
the page's language by itself; for a plain `<a>`, use `localizePath('/features/', locale)`.

**Automatic language.** A first-time visitor on an English page is sent to the Russian version
when their browser language is Russian or their device's time zone is in Russia. The rules are
`localeDetection` in `src/i18n/index.ts`. This is a guess from browser settings, made in the
browser; it does not look up the visitor's IP address. As soon as a visitor uses the language
switcher, their choice is saved and always wins. Search engine crawlers are not redirected.

Search engines are told about the two versions through `hreflang` links on every page and in
the sitemap. `llms.txt` and `llms-full.txt` are in English.

## Deploying with Docker

`Dockerfile` builds the site and packs it into an image of about 15 MB: the built pages and one
small static web server ([static-web-server](https://static-web-server.net)), with no shell,
Node or Bun inside. Text files are Brotli-compressed at build time, hashed assets in `/_astro/`
are cached for a year, and pages are always revalidated so a deploy shows at once. The server
settings are in `sws.toml`.

```bash
cd deployment/site
docker compose up -d --build                                  # builds for https://pikslots.com
SITE_URL=https://staging.pikslots.com docker compose up -d --build
```

The container joins the external `nginx` network and listens on port 80 as `pikslots_site`;
point the reverse proxy at `http://pikslots_site:80`. `GET /health` answers 200 for uptime checks.

## Common changes

**Add a feature page.** Create `src/content/features/en/my-feature.md` with the same frontmatter
as the existing files, and its translation in `features/ru/`. It appears in the footer, in the
sitemap and in `llms.txt` automatically. Set `placement` to say where it shows (see below), and
`order` for its position there.

**Move a feature between the home page and the grid.** Each feature page's `placement` decides
where it is shown:

- `placement: home`: a row with a screenshot on the home page, in `order`. These are the main
  features; `/features/` links to them at the top.
- `placement: grid`: a card in the grid on `/features/`, in `order`, before the capability tiles.
  Its card opens a dialog with its recording, so it also needs `demo:` (its folder in
  `src/assets/`, see "Record a feature demo").

Moving one is that one line, in both languages. The other cards of the grid are the capability
tiles in `src/data/product.ts`: each has an `id` (also its address, `/features/#<id>`), a `demo`
folder and three points, with its `title`, `text`, `description` and `points` under
`capabilities.items.<id>` in the locale files.

**Record a feature demo.** Every card in the `/features/` grid opens a dialog that plays a
recording of the flow in the real app (`components/ui/DemoDialog.astro`, which `/integrations/`
uses too, playing `components/ui/FlowDemo.astro`). A recording is a folder in `src/assets/<name>/`
with one WebP per step in `light/` and `dark/`, and a `manifest.json` with each step's caption,
how long it stays and where the pointer clicks. Only the first frame is in the page, and only
once its dialog opens; the rest load for the theme in use.

Each recording is made by its own script, `scripts/capture-<name>.mjs`, built on
`scripts/lib/demo-recorder.mjs`. To re-record one, with the API and the app running:

1. Fill the local database with demo data first, so the screens aren't empty. The recordings
   were made with a salon: team members Maya Chen, Leo Martins and Priya Nair; services in
   Hair, Colour and Treatments groups (Women's cut, Blow-dry, Colour & gloss, ...); a
   "Styling workshop" class with sessions; customers such as Emma Wilson (with notes); and a
   week of bookings around today. Some scripts click those names.
2. Run the script, e.g. `node scripts/capture-branding-demo.mjs`. It signs in as the seeded
   platform owner (`owner@pikslots.com` / `admin12345`; set `PIKSLOTS_USER` and `PIKSLOTS_PASSWORD` for
   another account), plays the flow in light and dark mode and replaces the folder's frames and
   manifest.

The scripts change nothing in the app: every request that would save data is answered by the
script, and the screens after a "save" are given the new data in the browser. Development names
are swapped for demo ones before each frame (`localhost:5173` becomes `pikslots.com`, and so on).
Swaps for your own development data that shouldn't be in the repository (say, a customer you
created with your real phone number) go in `scripts/demo-replacements.local.json`, which git
ignores: `{ "<text on screen>": "<text in the frame>" }`.

To add a recording, copy a script such as `scripts/capture-booking-rules-demo.mjs`, change the
flow, and call `frame({ phase, caption, click })` for each step, where `click` is what the
pointer clicks to get to the next frame. Use at most three phases. Then add its texts under
`demos.<name>` in each locale file: `alt`, a label per phase under `phases` ("1", "2", "3") and,
under `captions`, each English caption with its translation. Captions are translation keys, so
keep "." and ":" out of them.

**Add a solution page.** Create `src/content/industries/en/my-industry.md` and its translation.
The `features` list holds feature file names.

**Add or edit a question.** Add an entry to `src/data/faqs.ts`, then its `question` and `answer`
under `faq.items` in each locale file. Set `featured: true` to show it on the home page. FAQ
structured data updates automatically.

**Add or edit an integration.** Put its logo in `src/assets/integrations/` as an SVG, add an entry
to `src/data/integrations.ts`, then its `name` and `text` under `integrations.items` in each
locale file. Set `available: true` once it ships to remove the "Coming soon" badge.

**Retake the screenshots.** Feature images exist in a light and a dark version, and both are
generated, not hand-made:

1. With the app running, capture every screen in both themes at 2x resolution:
   `PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... bunx nx run site:screenshots:capture`
   This signs in to the dashboard, saves full-window captures into `src/assets/screenshots/raw/`
   and changes nothing in the app. Add screen names to capture only some: `... -- team calendar`.
   The two class screens need class sessions in the calendar: `class-session` opens the session
   named in `PIKSLOTS_CLASS_SESSION` (default `Reformer Pilates (7/8)`), and `class-session-new`
   fills in the Classes tab of a new appointment without saving it. `manage-booking`, `payments`
   and `umami` show data the development database doesn't have (a "Manage booking" link, YooKassa
   payments, a connected Umami); the script gives it to the page in the browser.
2. Cut them into the focused crops the site uses: `bunx nx run site:screenshots`. The regions are
   listed in `scripts/polish-screenshots.ts`; adjust them there if the app's layout changes.

`dashboard-light.png`, `dashboard-dark.png` and `calendar.png` are hand-picked captures with
more data in them and are used as they are: replace them directly. How an image is staged (centred card or browser window, an optional inset image, an
optional callout chip, and the `imageDark`/`insetDark` twins shown in dark mode) is set in the
`visual` block of each feature's frontmatter and drawn by
`components/ui/FeatureVisual.astro`.

**Change the hero animation.** The hero plays a recording of the real app: a business is added,
it appears beside the others, then an appointment is created. To re-record it, with the app running:

`PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... bunx nx run site:screenshots:hero`

`scripts/capture-hero-demo.mjs` plays the flow in light and dark mode and saves one frame per step
into `src/assets/hero-demo/`, with a `manifest.json` that records where the pointer clicks and the
caption for each frame. It saves nothing in the app (the two "create" requests are answered by the
script), so it can be re-run freely. `components/sections/HeroDemo.astro` plays the frames; its
timings are constants at the bottom of the file. Visitors who prefer reduced motion see the first
frame only.

**Retake the reviews image.** The home page's reviews section shows one composed image, in light
and dark. With the app running:

1. `PIKSLOTS_USER=... PIKSLOTS_PASSWORD=... node scripts/capture-reviews.mjs` captures Settings →
   Reviews, the booking page's reviews and the review form into `src/assets/reviews/raw/`. The
   review requests are answered by the script with demo reviews, so nothing in the app changes.
2. `node scripts/compose-reviews.mjs` lays them out on the indigo stage and saves
   `src/assets/reviews/reviews-showcase-light.webp` and `-dark.webp`.

**Change the brand.** Edit the tokens at the top of `src/styles/global.css`. Fonts are configured
in `astro.config.mjs` and are downloaded and self-hosted at build time.

**Add a contributor.** Append an entry to `src/data/contributors.ts`. Avatars come from GitHub
and are downloaded at build time, so the build needs network access.

**Light and dark mode.** The site follows the visitor's system setting until they use the toggle
in the header, which saves their choice. Components use semantic colour names (`surface`, `ink`,
`muted`, `line`, `primary`, `primary-soft`, ...) and the `.dark` block in `src/styles/global.css`
redefines them, so new components work in both modes without extra code. Use `night` for
surfaces that stay dark in both modes, and the `dark:` variant for the rare one-off.

**Analytics.** The site reports to Umami. The script address and website id are in
`analytics` in `src/config/site.ts` (empty `websiteId` switches it off), and the script is only
added to production builds. The events it records are listed at the top of
`src/scripts/analytics.ts`.

**Show a "Sign in" link.** Set `links.app` in `src/config/site.ts` to the dashboard URL.

Icons are [Lucide](https://lucide.dev/icons) names, used as `<Icon name="calendar-check" />` or as
an `icon:` field in content. An unknown name fails the build.

## SEO and GEO

Search and AI answer engines are served by the same sources of truth:

- **Metadata:** `Seo.astro` writes the title, description, canonical URL, Open Graph and Twitter
  tags for every page. Pages only pass a title and a description.
- **Structured data:** `lib/schema.ts` builds schema.org JSON-LD: `Organization` and `WebSite` on
  every page, `SoftwareApplication` on the home page, `FAQPage` wherever questions appear, and
  `BreadcrumbList` on inner pages.
- **Sitemap and robots:** `@astrojs/sitemap` generates `sitemap-index.xml`. `robots.txt` allows
  all crawlers and names the AI crawlers explicitly.
- **llms.txt:** `/llms.txt` is a Markdown index of the site and `/llms-full.txt` is the full
  content in one file, both generated from the content collections.
- **Answer-first content:** every feature and solution has a `summary` field that is rendered at
  the top of its page and reused in `llms.txt`, so the short answer always comes first.

## Measuring performance

Run Lighthouse against the production build, not the dev server. The dev server serves
unminified code plus Astro's dev toolbar, which lowers the Performance score and fails one SEO
audit that the real site passes:

```bash
bunx nx run site:build && bunx nx run site:preview   # then audit http://localhost:4321
```

## Deployment

`bunx nx run site:build` writes plain static files to `dist/`. Serve that folder from any static
host or CDN. `trailingSlash` is set to `always`, so configure the host to serve
`/features/` from `features/index.html` (the default almost everywhere).
