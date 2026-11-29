# CLUTCH.GG API — контейнер для Railway / VPS
FROM node:22-slim AS base
WORKDIR /app

# Зависимости (package-lock.json зафиксирован)
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Исходники и общие модули
COPY tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY shared ./shared
COPY server ./server

# Генерация Prisma-клиента (для DB_DRIVER=mysql)
RUN npx prisma generate || true

ENV NODE_ENV=production
ENV PORT=8787

EXPOSE 8787

CMD ["npm", "run", "start"]
