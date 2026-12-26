# Pikslots Docs

The developer documentation for [Pikslots](https://github.com/Pikslots/pikslots), the open-source scheduling platform: architecture, backend and frontend guides, the REST API reference and the database schema.

It is a Next.js site. Pages are MDX, the API reference is generated from the API's own OpenAPI document, and the diagrams are components, so everything can be themed and translated.

## Run it

From the repository root:

```bash
bun install
bunx nx run docs:dev                # http://localhost:4000
```

| Command | Does |
| --- | --- |
| `bunx nx run docs:dev` | Start the site in watch mode. Builds the vendored packages first. |
| `bunx nx run docs:build` | Export the site to `apps/web/out`. Every page is rendered, so a broken MDX file fails here. |
| `bunx nx run docs:preview` | Serve the export locally |
| `bunx nx run docs:lint` | ESLint |
| `bunx nx run docs:typecheck` | TypeScript |
| `bunx nx run docs:openapi:sync` | Refresh the API reference from a running API |

Set `DOCS_URL` at build time to the site's public origin (default `https://docs.pikslots.com`). It is used for canonical links and `llms.txt`.

## Where things are

```
packages/docs/
├── apps/web/                   The site
│   ├── contents/
│   │   ├── en/                 The pages (MDX), one folder per sidebar section
│   │   └── openapi/            Snapshot of the API's OpenAPI document
│   ├── dictionaries/en.json    Every short text outside the pages
│   ├── app/[lang]/             Routes: home, /docs, /reference
│   ├── components/             Layout, MDX blocks and diagrams
│   ├── lib/                    Languages, navigation, search index, llms.txt
│   └── scripts/                sync-openapi, and the image's precompress and dedupe steps
├── Dockerfile                  Builds the static image (context: the repository root)
├── sws.toml                    Settings of the static server inside the image
└── packages/                   Vendored Ariadocs libraries the site is built on
    ├── lib-mdx, lib-openapi, lib-components, lib-core
    └── ui, eslint-config, typescript-config
```

## Deploying

The site is a **static export**: `next build` writes plain files to `apps/web/out`, and there is no Node.js server in production. The Docker image is those files plus one small static web server ([static-web-server](https://static-web-server.net)), about 45 MB, with no shell, Node or Bun inside.

```bash
cd deployment/docs
docker compose up -d --build                                       # builds for https://docs.pikslots.com
DOCS_URL=https://docs-staging.pikslots.com docker compose up -d --build
```

The container joins the external `nginx` network and listens on port 80 as `pikslots_docs`; point the reverse proxy at `http://pikslots_docs:80`. `GET /health` answers 200 for uptime checks.

What the image build does to keep it small and fast:

- Text files are Brotli-compressed once, at the highest level, and served as they are.
- Identical files are stored once. Next.js repeats each shared layout's data in every page's folder; `scripts/dedupe.mjs` turns the copies into hard links.
- Hashed assets in `/_next/static/` are cached for a year; pages are always revalidated, so a deploy shows at once.

Because nothing runs on the server, a URL without a language code (`/`, `/docs/...`) is a tiny static page that picks the reader's language in the browser (`components/locale-redirect.tsx`). Anything that needs a request at runtime (Next.js proxy, redirects, headers, cookies, server actions) is not available.

## Writing

Add a page by creating an `.mdx` file under `apps/web/contents/en/<section>/` and listing it in that folder's `_meta.json`. Search, the sidebar, previous and next links and `llms.txt` pick it up.

Pages can use callouts, cards, steps, tabs and a set of diagram components (tiers, sequence, flow, rings, the package graph and the database relationship map). The site documents them, with live examples, in **Guides → Writing docs** (`contents/en/guides/writing-docs.mdx`).

## The API reference

`/reference` is generated from `apps/web/contents/openapi/pikslots.json`. After changing endpoints, DTOs or Swagger decorators, start the API with `ENABLE_API_DOCS=true` and run:

```bash
bunx nx run docs:openapi:sync
API_URL=https://api.example.com bunx nx run docs:openapi:sync   # from another API
```

The script fetches `/api-json` and tidies it for publication: it describes the real cookie authentication, marks the public routes, gives operations readable ids, and names and orders the tags.

## Languages

The site is built to be translated. Every URL starts with a language code (`/en/docs/…`), interface text comes from `dictionaries/<language>.json`, and pages live in `contents/<language>/`. A language can be switched on before any page is translated: untranslated pages show the English text with a notice.

It ships in English. To add Russian or another language, follow **Guides → Translating the docs** (`contents/en/guides/translating-the-docs.mdx`). In short:

1. Add the code to `locales` and `localeNames` in `apps/web/lib/i18n.ts`.
2. Copy `dictionaries/en.json`, translate it, and register it in `apps/web/lib/dictionary.ts`.
3. Create `contents/<code>/` and translate pages into it one at a time.

## Analytics

Production builds load [Umami](https://umami.is) (no cookies, no personal data). Besides page views, the site reports how the docs are used: searches and searches with no results, "Was this page helpful?" answers, code copies, scroll depth, navigation, API reference usage, outbound links and 404s. The full list of events is at the top of `apps/web/lib/analytics.ts`; the script address and website id are in `apps/web/lib/site.ts` (an empty `websiteId` switches analytics off).

## Design

The theme mirrors the product and the marketing site: indigo primary, amber accent, purple-tinted neutrals and square corners. Tokens are in `apps/web/app/site.css`; fonts are set in `apps/web/app/[lang]/layout.tsx` (Inter, Bricolage Grotesque for headings, Fira Code, and Roboto Bold for the wordmark).

## Built on Ariadocs

The site is built with [Ariadocs](https://github.com/nisabmohd/Aria-Docs) by Nisab Mohd (MIT). Its packages are vendored in `packages/` and consumed as workspace packages; `skills/` holds its agent skills, and `PUBLISH.md` and the READMEs inside `packages/lib-*` are upstream documents about those libraries. See `LICENSE.txt`.

```bash
bunx nx run-many -t test -p "@ariadocs/*"     # the vendored packages' own tests
```
