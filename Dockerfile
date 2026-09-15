# syntax=docker/dockerfile:1

# ---- Stage 1: build ----
# Builds the Nitro server output (.output/) and the bundled simulator worker
# (server/workers/dist/simulator-worker.mjs). Both are produced by `npm run build`,
# which runs `build:workers && nuxt build`.
FROM node:24-alpine3.24 AS builder

WORKDIR /app

# Install full deps (devDependencies are required for the build; `postinstall`
# runs `nuxt prepare`). Cached separately from source for faster rebuilds.
COPY package.json package-lock.json ./
RUN npm ci

# Build the app. Produces:
#   .output/                                  (self-contained Nitro server)
#   server/workers/dist/simulator-worker.mjs  (self-contained worker, deps inlined)
COPY . .
RUN npm run build

# ---- Stage 2: runtime ----
# Minimal image: only the build artifacts. No project node_modules needed —
# .output bundles its own deps, and the worker is fully self-contained.
FROM node:24-alpine3.24 AS runner

WORKDIR /app

ENV NODE_ENV=prod \
    NITRO_HOST=0.0.0.0 \
    NITRO_PORT=3000

# Nitro server bundle.
COPY --from=builder /app/.output ./.output

# Essential: simulator.post.ts spawns the worker from
# `path.resolve(process.cwd(), "server/workers/dist/simulator-worker.mjs")`,
# NOT from the Nitro asset bundle. CWD is /app at runtime, so it must live here.
COPY --from=builder /app/server/workers/dist ./server/workers/dist

# Drop privileges (the `node` user ships in the official image).
USER node

EXPOSE 3000

# Basic liveness check against the SSR root page.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1

CMD ["node", ".output/server/index.mjs"]
