# Игра: страница собирается в первом слое, в готовый образ попадают только сервер и собранные файлы.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY sounds ./sounds
COPY tools/build.ts ./tools/
COPY shared ./shared
COPY server ./server
COPY client ./client
RUN npx tsc -p tsconfig.json && node tools/build.ts /app/dist

FROM node:24-alpine AS app
LABEL app=ferma
ENV NODE_ENV=production PORT=8080 DIST=/app/dist ART=/art
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY shared ./shared
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server/index.ts"]

# То же вместе с готовыми картинками: для сервера, где службы нарезки нет.
FROM app AS server
COPY art/ready /art
