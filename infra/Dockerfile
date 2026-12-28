# Duas imagens finais: `api` (Node) e `web` (Caddy com o site compilado).
# Contexto de build: a raiz do repositório.
ARG NODE_IMAGE=node:26.15.1-alpine
ARG CADDY_IMAGE=caddy:2.11.9-alpine

# Só os package.json, para o cache das dependências não cair a cada mudança de código.
FROM ${NODE_IMAGE} AS manifests
WORKDIR /src
COPY . .
RUN mkdir /manifests && cp package.json package-lock.json /manifests/ \
  && for file in apps/*/package.json packages/*/package.json; do \
    mkdir -p "/manifests/${file%/*}" && cp "$file" "/manifests/$file"; \
  done

FROM ${NODE_IMAGE} AS api-deps
WORKDIR /app
COPY --from=manifests /manifests ./
RUN npm ci --omit=dev --workspace=@fluengo/api --no-audit --no-fund && npm cache clean --force

FROM ${NODE_IMAGE} AS site
WORKDIR /app
COPY --from=manifests /manifests ./
RUN npm ci --workspace=@fluengo/web --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
ARG PWA_DISABLED=0
RUN npm run build --workspace=@fluengo/web

FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-deps /app ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY content ./content
# Vale mesmo que a cópia na VPS tenha sido feita com permissões restritas.
RUN chmod -R a+rX package.json apps packages content
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --start-interval=2s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# O Node é o processo 1 e trata o SIGTERM (apps/api/src/server.ts).
CMD ["node", "apps/api/src/server.ts"]

FROM ${CADDY_IMAGE} AS web
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=site /app/apps/web/dist /srv
RUN chmod -R a+rX /etc/caddy /srv && chown -R 1000:1000 /data /config
USER 1000:1000
