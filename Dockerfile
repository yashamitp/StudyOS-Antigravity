# Multi-stage production Dockerfile for StudyOS (API, Worker, and Web static assets)
# Excludes studyos-reference/, test fixtures, and visual artifacts via .dockerignore.

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/domain/package.json packages/domain/
COPY packages/db/package.json packages/db/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm ci

COPY packages ./packages
COPY apps ./apps
COPY licenses ./licenses

RUN npm run db:generate && npm run build

# --- Runtime Stage: API & Background Worker ---
FROM node:22-alpine AS api
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S studyos && adduser -S studyos -G studyos

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api ./apps/api
COPY --from=builder /app/licenses ./licenses

RUN mkdir -p /app/uploads && chown -R studyos:studyos /app/uploads

USER studyos
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1

CMD ["node", "apps/api/dist/index.js"]

# --- Runtime Stage: Nginx Web + Single-Origin Reverse Proxy ---
FROM nginx:1.27-alpine AS web
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY --from=builder /app/licenses /usr/share/nginx/html/licenses
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/api/health || exit 1
