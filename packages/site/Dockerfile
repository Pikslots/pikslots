# syntax=docker/dockerfile:1

# Marketing site: a static Astro build served by static-web-server.
# The final image holds one small static binary and the built pages, nothing else: no shell,
# no package manager, no Node or Bun.
#
# Build context must be the monorepo root (the lockfile lives there).
# e.g. docker build -f packages/site/Dockerfile --build-arg SITE_URL=https://pikslots.com .

FROM oven/bun:1.5.0-slim AS build
WORKDIR /app

# Dependencies first, so this layer is reused until a package.json or the lockfile changes.
# Every workspace's package.json is needed for the lockfile to match, but only the site's
# dependencies are installed.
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
    bun install --frozen-lockfile --filter site --ignore-scripts

# Only the site's sources: changes to the api or ui never rebuild this image.
COPY packages/site packages/site
WORKDIR /app/packages/site

# The public origin is baked into canonical URLs, the sitemap, robots.txt and llms.txt.
ARG SITE_URL=https://pikslots.com
ENV SITE_URL=$SITE_URL \
    ASTRO_TELEMETRY_DISABLED=1

# The cache mount keeps optimized images and downloaded fonts between builds.
RUN --mount=type=cache,target=/app/packages/site/node_modules/.astro \
    bun --bun astro build

# Compress text files once, at the highest level, so the server never compresses on the fly.
RUN bun scripts/precompress.ts dist


FROM joseluisq/static-web-server:2 AS runtime
COPY packages/site/sws.toml /etc/sws.toml
COPY --from=build /app/packages/site/dist /public

ENV SERVER_CONFIG_FILE=/etc/sws.toml
# Any unprivileged user: the server only reads files.
USER 65532:65532
EXPOSE 80
