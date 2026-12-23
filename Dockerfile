# syntax=docker/dockerfile:1

# ---- 1. Build: compila front-end (Vite) e back-end (tsc) ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.server.json ./
COPY client ./client
COPY server ./server
RUN npm run build

# ---- 2. Dependências de produção ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- 3. Imagem final ----
FROM node:20-alpine
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

COPY --chown=node:node package.json ./
COPY --chown=node:node --from=deps /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node server/db/migrations ./server/db/migrations
COPY --chown=node:node bin ./bin
# Pasta dos anexos (montada como volume); criada aqui para o volume herdar o dono "node".
RUN mkdir -p /app/uploads && chown node:node /app/uploads

# Usuário sem privilégios (já existe na imagem oficial do Node).
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/saude" >/dev/null || exit 1

CMD ["node", "dist/server/index.js"]
