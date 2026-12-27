# Build context must be the monorepo root (bun workspaces + nx need the whole tree).
# e.g. docker build -f packages/ui/Dockerfile -t pikslots-ui .
#
# The image isn't tied to a domain: the API URL and root domain are read from PIKSLOTS_*
# environment variables when the container starts (see docker/40-pikslots-config.sh).
#   docker run -e PIKSLOTS_API_URL=https://api.example.com -e PIKSLOTS_ROOT_DOMAIN=example.com pikslots-ui

# Pinned to the bun version in the root package.json's packageManager.
FROM oven/bun:1.5.0 AS base
WORKDIR /app
# no .git dir in the build context - skip husky's git-hook install
ENV HUSKY=0

FROM base AS deps
COPY package.json bun.lock ./
COPY packages/api/package.json packages/api/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/domain/package.json packages/domain/package.json
COPY packages/datetime/package.json packages/datetime/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN bun install --frozen-lockfile

FROM deps AS build
COPY . .
RUN bunx nx build ui

FROM nginx:1.27-alpine AS runtime
COPY packages/ui/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/ui/build /usr/share/nginx/html
# Writes /config.js from PIKSLOTS_* env vars before nginx starts, and stops the container if a required one is missing
COPY --chmod=755 packages/ui/docker/40-pikslots-config.sh /docker-entrypoint.d/40-pikslots-config.sh

EXPOSE 80
