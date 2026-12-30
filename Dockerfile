FROM node:22.23.3-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@10.19.0 --no-audit --no-fund

FROM base AS build
ENV CI=true npm_config_store_dir=/pnpm/store
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY next.config.ts tsconfig.json ./
COPY src ./src
RUN pnpm build && rm -rf .next/cache
RUN --mount=type=cache,target=/pnpm/store pnpm prune --prod

FROM base AS runtime
ENV NODE_ENV=production DATA_DIR=/data DATABASE_URL=file:/data/database/cms.sqlite
RUN mkdir -p /data /app/.next/cache && chown node:node /data /app/.next/cache
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY package.json next.config.ts tsconfig.json ./
COPY drizzle ./drizzle
COPY scripts/manage.ts scripts/migrate-content.ts scripts/rehearse.ts ./scripts/
COPY LICENSE ./
COPY src/core ./src/core
COPY src/modules ./src/modules
COPY src/themes/default/manifest.ts ./src/themes/default/manifest.ts
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=4 CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/v1/system/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["sh", "-ec", "pnpm db:prepare && exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000"]
