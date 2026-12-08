FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --chmod=644 package.json package-lock.json ./
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
COPY src/server ./src/server
COPY src/shared ./src/shared
COPY src/renderer/src/i18n/en.json ./src/renderer/src/i18n/en.json
RUN npm run build:server

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --chmod=644 package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force \
    && mkdir /data /backups && chown node:node /data /backups
COPY --from=build /app/out/server ./server
ARG BUILDERR_VERSION=dev
ARG BUILDERR_TEST_SERVER=false
ENV BUILDERR_VERSION=$BUILDERR_VERSION BUILDERR_TEST_SERVER=$BUILDERR_TEST_SERVER
LABEL org.opencontainers.image.source="https://github.com/0le-292/builderr"
USER node
EXPOSE 8787
CMD ["node", "server/standalone-main.js"]
