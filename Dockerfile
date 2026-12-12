FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --chmod=644 package.json package-lock.json ./
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
COPY --chmod=644 vite.server.config.ts ./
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
COPY --from=build /app/dist/server ./dist/server
COPY --chmod=755 deploy/builderr /usr/local/bin/builderr
ARG BUILDERR_VERSION=dev
ARG BUILDERR_TEST_SERVER=false
ENV BUILDERR_VERSION=$BUILDERR_VERSION BUILDERR_TEST_SERVER=$BUILDERR_TEST_SERVER \
    BUILDERR_HOST=0.0.0.0 BUILDERR_PORT=8787 BUILDERR_BACKUP_DIR=/backups
LABEL org.opencontainers.image.source="https://github.com/0le-292/builderr"
USER node
EXPOSE 8787
CMD ["builderr"]
