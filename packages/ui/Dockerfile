# Build context must be the monorepo root (bun workspaces + nx need the whole tree).
# e.g. docker build -f packages/ui/Dockerfile -t pikslots-ui .
#
# The image isn't tied to a domain: the API URL and root domain are read from PIKSLOTS_*
# environment variables when the container starts (see docker/40-pikslots-config.sh).
#   docker run -p 8080:8080 -e PIKSLOTS_API_URL=https://api.example.com -e PIKSLOTS_ROOT_DOMAIN=example.com pikslots-ui

# Pinned to the bun version in the root package.json's packageManager.
FROM oven/bun:1.5.0 AS base
WORKDIR /app
# no .git dir in the build context - skip husky's git-hook install
ENV HUSKY=0

# Every workspace's package.json and nothing else, so the install sees the same workspaces as
# bun.lock (a frozen install fails otherwise) and a new workspace needs no change here. Copying
# them from this stage keeps the install layer cached until a package.json or the lockfile changes.
FROM base AS manifests
COPY . .
RUN find . -type f ! -name package.json ! -name bun.lock -delete && find . -type d -empty -delete

FROM base AS deps
COPY --from=manifests /app ./
RUN bun install --frozen-lockfile

FROM deps AS build
COPY . .
RUN bunx nx build ui

# nginx as uid 101 instead of root, listening on 8080 because it can't bind ports below 1024.
# Mainline, which nginx recommends for production: security fixes ship there first, often weeks before stable.
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
# Alpine's security fixes reach its package mirror before the next base image, so take them at build time.
USER root
RUN apk upgrade --no-cache
USER 101
COPY packages/ui/nginx.conf /etc/nginx/conf.d/default.conf
COPY packages/ui/docker/security-headers.conf /etc/nginx/snippets/pikslots-security-headers.conf
COPY --from=build /app/packages/ui/build /usr/share/nginx/html
# The one file nginx's user writes: the script below fills it in at every start. Group 0 and
# group-writable, so it also works when the container runs as an arbitrary uid (OpenShift).
COPY --from=build --chown=101:0 --chmod=664 /app/packages/ui/build/config.js /usr/share/nginx/html/config.js
# Writes /config.js from PIKSLOTS_* env vars before nginx starts, and stops the container if a required one is missing
COPY --chmod=755 packages/ui/docker/40-pikslots-config.sh /docker-entrypoint.d/40-pikslots-config.sh

EXPOSE 8080
# busybox wget ships with the alpine base; /healthz is answered by nginx itself.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]

# Set last so a new version doesn't invalidate the layers above. CI passes both.
# e.g. docker build -f packages/ui/Dockerfile --build-arg APP_VERSION=1.2.0 --build-arg GIT_REVISION=$(git rev-parse HEAD) .
ARG APP_VERSION=dev
ARG GIT_REVISION=unknown
LABEL org.opencontainers.image.title="Pikslots UI" \
      org.opencontainers.image.description="The Pikslots dashboard and public booking pages, served by nginx." \
      org.opencontainers.image.version="$APP_VERSION" \
      org.opencontainers.image.revision="$GIT_REVISION" \
      org.opencontainers.image.source="https://github.com/Pikslots/pikslots" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.url="https://pikslots.com"
