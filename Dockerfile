# syntax=docker/dockerfile:1
# Imagen de VectixIA Inmora: la misma para todas las inmobiliarias (cambia solo el .env).
# Un contenedor corre la app (migra la base y levanta Next) y otro, con la misma imagen, el worker.

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# 1) Dependencias (capa cacheada mientras no cambie el lockfile)
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY scripts/solo-pnpm.js scripts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# 2) Build de Next (salida standalone) y de los procesos aparte (worker, migraciones, alta de admin)
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build && pnpm empaquetar

# 3) Respaldos (docker compose: servicio "respaldo"). Parte de la imagen oficial de MySQL, que trae
#    mysqldump y mysql de la misma versión que la base, y le suma Node para el cifrado y la retención.
FROM mysql:8.4 AS respaldo
COPY --from=base /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY package.json ./
ENV NODE_ENV=production TZ=America/Argentina/Buenos_Aires UPLOADS_DIR=/app/uploads RESPALDO_DIR=/respaldos
ENTRYPOINT []
CMD ["node", "dist/respaldo-programado.mjs"]

# 4) Imagen final (la de la app; es la última para que sea la que se arma por defecto): solo lo necesario para correr, sin código fuente ni herramientas de desarrollo
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 UPLOADS_DIR=/app/uploads
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/db/migraciones ./db/migraciones
COPY --from=build --chown=node:node /app/db/datos ./db/datos
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "node dist/migrar.mjs && exec node server.js"]
