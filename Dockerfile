# syntax=docker/dockerfile:1
#
# Monorepo-Build pro App via `turbo prune <APP> --docker`. Der Build-Kontext ist
# das erzeugte ./out-Verzeichnis (json/ = Manifeste+Lockfile, full/ = Source).
# Aufruf (siehe scripts/build-and-push.sh):
#   pnpm exec turbo prune <app> --docker
#   docker buildx build -f Dockerfile --build-arg APP=<app> --target runner   out
#   docker buildx build -f Dockerfile --build-arg APP=<app> --target migrator out
#
# Image-Artefakte: runner = Next standalone + `node server.js`; migrator = prisma
# CLI + recovery.
ARG APP

# ── Basis: Node 26 + pnpm via corepack ───────────────────────────────────────
# Node bringt corepack seit 25 nicht mehr mit → über npm in fester Version (dieselbe
# wie in scripts/bootstrap-dev.sh); die pnpm-Version kommt weiter aus `packageManager`
# in der Root-package.json.
FROM node:26-alpine AS base
RUN npm install -g corepack@0.36.0 && corepack enable
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

# ── deps: nur Manifeste + Lockfile → Install (cache-stabiler Layer) ───────────
FROM base AS deps
WORKDIR /app
COPY json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# ── builder: voller Source → turbo build (prisma generate + next build) ───────
FROM base AS builder
ARG APP
WORKDIR /app
COPY --from=deps /app/ .
COPY full/ .
RUN pnpm exec turbo run build --filter="${APP}"

# ── migrator: One-shot Migrations-Job (prisma migrate deploy + Recovery) ──────
# Das App-Skript run-migrations-with-recovery.sh nutzt absolute /app-Pfade
# (/app/node_modules/prisma, /app/scripts) → der Migrator legt die App-Wurzel
# flach auf /app ab und installiert dort prisma CLI + Recovery-Deps.
# Bewusst via npm (nicht pnpm): flaches node_modules, kein pnpm-10-Build-Gate —
# prisma-Engines werden normal per postinstall geholt.
FROM node:26-alpine AS migrator
ARG APP
WORKDIR /app
COPY full/apps/${APP}/prisma ./prisma
COPY full/apps/${APP}/prisma.config.ts ./prisma.config.ts
COPY full/apps/${APP}/scripts ./scripts
# Nur was migrate deploy + Recovery braucht: prisma-CLI (zieht @prisma/engines),
# pg (Recovery-Skript), dotenv (von prisma.config.ts importiert). KEIN
# @prisma/client/adapter (effect/electric-sql) und KEIN tsx (esbuild) → schlank.
# Ohne Lockfile löst npm hier bei jedem Build neu auf, samt postinstall. Deshalb die Versionen exakt wie im Catalog
# (prüft scripts/consistency-check.sh) und --before: auch transitive Pakete nur, wenn sie mindestens sieben Tage alt
# sind, wie minimumReleaseAge in pnpm-workspace.yaml.
RUN npm install --no-package-lock --no-save \
      --before="$(node -e 'console.log(new Date(Date.now() - 7 * 864e5).toISOString())')" \
      prisma@7.10.1 pg@8.23.1 dotenv@18.0.10
ENV NODE_ENV=production
RUN chmod +x /app/scripts/run-migrations-with-recovery.sh
CMD ["./scripts/run-migrations-with-recovery.sh"]

# ── runner: schlankes Produktions-Image (Next standalone, ohne prisma CLI) ────
FROM node:26-alpine AS runner
ARG APP
ENV APP=${APP}
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# Standalone enthält server.js + getractes node_modules (Tracing-Wurzel = Repo).
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/${APP}/public ./apps/${APP}/public

# Upload-Verzeichnis (Compose mountet hier ein Volume; UPLOAD_DIR=/app/uploads).
RUN mkdir -p /app/uploads && chown nextjs:nodejs /app/uploads

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
# server.js liegt monorepo-bedingt unter apps/<APP>/. JSON/exec-Form + `exec` →
# node ersetzt die Shell (wird PID 1) und bekommt SIGTERM direkt → graceful
# Shutdown bei `docker stop`/Redeploy. $APP wird von sh interpoliert.
CMD ["sh", "-c", "exec node apps/$APP/server.js"]
