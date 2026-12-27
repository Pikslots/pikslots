# Build context must be the monorepo root (bun workspaces + nx need the whole tree).
# e.g. docker build -f packages/api/Dockerfile .

# Pinned to the bun version in the root package.json's packageManager.
FROM oven/bun:1.5.0 AS base
WORKDIR /app
# no .git dir in the build context - skip husky's git-hook install
ENV HUSKY=0

# Every workspace's package.json and nothing else, so the install sees the
# same workspaces as bun.lock (older bun versions refuse a frozen install
# otherwise) and a new workspace needs no change here. Copying them from this
# stage keeps the install layers cached until a package.json or the lockfile
# changes.
FROM base AS manifests
COPY . .
RUN find . -type f ! -name package.json ! -name bun.lock -delete && find . -type d -empty -delete

FROM base AS deps
COPY --from=manifests /app ./
RUN bun install --frozen-lockfile

FROM deps AS build
COPY . .
# api runs straight from TypeScript source at runtime (bun executes .ts
# natively and resolves the tsconfig baseUrl-relative "src/..." imports used
# throughout the app) - only the workspace libraries need a compile step,
# since their package.json "exports" point at ./dist
RUN bunx nx run-many -t build --projects=@pikslots/domain,@pikslots/datetime,@pikslots/shared

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=manifests /app ./
# Only the API's production dependencies (its workspace libraries included),
# not the frontend's or the docs site's.
RUN bun install --frozen-lockfile --production --filter '@pikslots/api'

COPY --from=build /app/packages/domain/dist packages/domain/dist
COPY --from=build /app/packages/datetime/dist packages/datetime/dist
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY packages/api/tsconfig.json packages/api/tsconfig.json
COPY packages/api/src packages/api/src

# Set last so a new version doesn't invalidate the install layers above. CI passes both.
# e.g. docker build -f packages/api/Dockerfile --build-arg APP_VERSION=1.2.0 --build-arg GIT_REVISION=$(git rev-parse HEAD) .
ARG APP_VERSION=dev
ARG GIT_REVISION=unknown
ENV APP_VERSION=$APP_VERSION
LABEL org.opencontainers.image.title="Pikslots API" \
      org.opencontainers.image.description="The Pikslots API: NestJS on Bun, with the booking engine, notifications and background jobs." \
      org.opencontainers.image.version="$APP_VERSION" \
      org.opencontainers.image.revision="$GIT_REVISION" \
      org.opencontainers.image.source="https://github.com/Pikslots/pikslots" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.url="https://pikslots.com"

WORKDIR /app/packages/api
# The API never writes to disk, so the base image's unprivileged user can run it.
USER bun
EXPOSE 3000
# The image has no curl or wget, so bun makes the request. The start period
# covers the migrations, which run before /health starts answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Exec form keeps bun as PID 1, so it gets SIGTERM from docker stop directly.
CMD ["bun", "src/main.ts"]
