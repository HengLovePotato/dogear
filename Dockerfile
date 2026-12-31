# syntax=docker/dockerfile:1.7
# Multi-stage build for Dogear.
#   runtime  Next.js standalone server (web UI + REST API in one process), runs as `node`
#   tools    migrations + demo seed, used by the one-shot `migrate` service in docker-compose.yml

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Dependencies (+ `prisma generate` via postinstall). Cached until the lockfile or schema changes.
FROM base AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
RUN npm run build

# Applies prisma/migrations and (optionally) resets the demo accounts, then exits.
FROM deps AS tools
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
ENV SEED_DEMO=true
CMD ["sh", "-c", "npx tsx prisma/migrate.ts && if [ \"$SEED_DEMO\" = \"true\" ]; then npx tsx prisma/seed.ts; fi"]

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
