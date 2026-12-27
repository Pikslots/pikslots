# syntax=docker/dockerfile:1

# Docs site: a static Next.js export served by static-web-server.
# The final image holds one small static binary and the exported pages, nothing else: no shell,
# no package manager, no Node or Bun.
#
# Build context must be the monorepo root (the lockfile lives there).
# e.g. docker build -f packages/docs/Dockerfile --build-arg DOCS_URL=https://docs.pikslots.com .

# Next.js builds on Node; Bun is only the package manager, copied in as a single binary.
FROM node:22-slim AS build
COPY --from=oven/bun:1.5.0-slim /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

# Dependencies first, so this layer is reused until a package.json or the lockfile changes.
# Every workspace's package.json is needed for the lockfile to match, but only the docs
# site's dependencies are installed.
COPY package.json bun.lock ./
COPY packages/api/package.json packages/api/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY packages/datetime/package.json packages/datetime/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/site/package.json packages/site/package.json
COPY packages/docs/package.json packages/docs/package.json
COPY packages/docs/apps/web/package.json packages/docs/apps/web/package.json
COPY packages/docs/packages/eslint-config/package.json packages/docs/packages/eslint-config/package.json
COPY packages/docs/packages/typescript-config/package.json packages/docs/packages/typescript-config/package.json
COPY packages/docs/packages/ui/package.json packages/docs/packages/ui/package.json
COPY packages/docs/packages/lib-core/package.json packages/docs/packages/lib-core/package.json
COPY packages/docs/packages/lib-openapi/package.json packages/docs/packages/lib-openapi/package.json
COPY packages/docs/packages/lib-mdx/package.json packages/docs/packages/lib-mdx/package.json
COPY packages/docs/packages/lib-components/package.json packages/docs/packages/lib-components/package.json
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts \
      --filter docs --filter '@ariadocs/*' --filter '@workspace/*'

# Only the docs sources: changes to the api, ui or marketing site never rebuild this image.
COPY packages/docs packages/docs

# The libraries the site is built on, in dependency order.
RUN cd packages/docs/packages/lib-core && bun run build \
 && cd ../lib-openapi && bun run build \
 && cd ../lib-mdx && bun run build \
 && cd ../lib-components && bun run build

WORKDIR /app/packages/docs/apps/web

# The public origin is baked into canonical URLs, hreflang links and llms.txt.
ARG DOCS_URL=https://docs.pikslots.com
ENV DOCS_URL=$DOCS_URL \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

# `next build` writes the whole site to out/ (see next.config.mjs). The cache mount keeps
# Next's build cache and the downloaded fonts between builds.
RUN --mount=type=cache,target=/app/packages/docs/apps/web/.next/cache \
    node_modules/.bin/next build

# Shrink the export:
#  1. The pages under /docs and /reference only redirect to a language (see
#     components/locale-redirect.tsx), so the data files Next.js writes for in-app navigation
#     to them are never requested.
#  2. Every text file gets a Brotli copy at the highest level, so the server never compresses
#     on the fly.
#  3. Identical files become hard links to one copy. Next.js repeats each shared layout's data
#     in every page's folder; the links keep every path working while storing the bytes once.
RUN find out/docs out/reference -name '*.txt' -delete \
 && node scripts/precompress.mjs out \
 && node scripts/dedupe.mjs out


FROM joseluisq/static-web-server:2 AS runtime
COPY packages/docs/sws.toml /etc/sws.toml
COPY --from=build /app/packages/docs/apps/web/out /public

ENV SERVER_CONFIG_FILE=/etc/sws.toml
# Any unprivileged user: the server only reads files.
USER 65532:65532
EXPOSE 80
