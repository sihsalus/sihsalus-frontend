# syntax=docker/dockerfile:1.20

# Install dependencies independently of application source changes.
FROM node:26-alpine AS dependencies
WORKDIR /app
RUN apk upgrade --no-cache
# Node 25+ no longer bundles Corepack, so it comes from npm first.
RUN npm install -g corepack@0.36.0 && corepack enable && corepack prepare yarn@4.18.1 --activate

# Copy root manifests first
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn/ ./.yarn/

# Preserve workspace paths so source edits can reuse the dependency layer.
COPY --parents packages/apps/*/package.json packages/libs/*/package.json packages/tooling/*/package.json ./
# Yarn resolves these local packages before the rest of the assembly scripts are copied.
COPY packages/tooling/scripts/webpack-error-renderer/ ./packages/tooling/scripts/webpack-error-renderer/
COPY packages/tooling/scripts/webpack-html-minifier/ ./packages/tooling/scripts/webpack-html-minifier/

ENV CI=true \
    YARN_NM_MODE=hardlinks-local \
    IBM_TELEMETRY_DISABLED=true \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
RUN --mount=type=cache,target=/root/.yarn/berry/cache \
    yarn install --immutable

# Stage 1: Build local @sihsalus/* modules
FROM dependencies AS builder
COPY turbo.json tsconfig.base.json ./
COPY packages/ ./packages/
# Some apps import shared illustrations and other static assets at build time.
COPY assets/ ./assets/

RUN --mount=type=cache,target=/app/node_modules/.cache \
    yarn turbo run build --filter='./packages/apps/*' --filter='./packages/libs/*'

# Drop the native TypeScript compiler and node-gyp after building. Neither
# init image compiles native addons or runs TypeScript checks.
# Keep the JavaScript compiler API and bundlers used by runtime SPA assembly.
FROM builder AS init-dependencies
RUN rm -rf node_modules/@typescript/native node_modules/@typescript/typescript-* node_modules/node-gyp \
    && rm -f node_modules/.bin/tsc node_modules/.bin/node-gyp

# Stage 2: Init container image
# Runs at deployment time: assembles built modules into SPA_OUTPUT_DIR,
# patches index.html with env vars (SPA_PATH, API_URL, SPA_CONFIG_URLS, SPA_DEFAULT_LOCALE,
# SIHSALUS_PUBLIC_SPA_URL),
# and copies config files. The infra repo mounts a shared volume at SPA_OUTPUT_DIR;
# a stock nginx serves from it — no runtime substitution needed.
FROM node:26-alpine AS init
WORKDIR /app

RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

ENV NODE_ENV=production \
    IBM_TELEMETRY_DISABLED=true \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
ENV SPA_OUTPUT_DIR=/spa
ENV SIHSALUS_PUBLIC_SPA_URL=

# Build provenance — supplied by CI (--build-arg) and promoted to env so the
# assemble step (run as CMD at container start) can stamp build-info.json.
ARG APP_VERSION=""
ARG GIT_SHA=""
ARG BUILD_TIME=""
ENV APP_VERSION=${APP_VERSION}
ENV GIT_SHA=${GIT_SHA}
ENV BUILD_TIME=${BUILD_TIME}

COPY --from=init-dependencies /app/node_modules ./node_modules
COPY --from=builder /app/packages/apps ./packages/apps
COPY --from=builder /app/packages/libs ./packages/libs
COPY --from=builder /app/packages/tooling/app-shell/ ./packages/tooling/app-shell/
COPY --from=builder /app/packages/tooling/openmrs/ ./packages/tooling/openmrs/
COPY --from=builder /app/packages/tooling/scripts/ ./packages/tooling/scripts/
COPY config/ ./config/
COPY assets/ ./assets/

CMD ["node", "packages/tooling/scripts/assemble-importmap.js"]

# Stage 3: Hardened init container image
# Same runtime behavior as `init`, but runs as a non-root user and keeps the
# published image target explicit for secure container workflows.
FROM node:26-alpine AS secure-init
WORKDIR /app

RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

ENV NODE_ENV=production \
    IBM_TELEMETRY_DISABLED=true \
    TURBO_TELEMETRY_DISABLED=1 \
    DO_NOT_TRACK=1
ENV SPA_OUTPUT_DIR=/spa
ENV SIHSALUS_PUBLIC_SPA_URL=

# Build provenance — supplied by CI (--build-arg) and promoted to env so the
# assemble step (run as CMD at container start) can stamp build-info.json.
ARG APP_VERSION=""
ARG GIT_SHA=""
ARG BUILD_TIME=""
ENV APP_VERSION=${APP_VERSION}
ENV GIT_SHA=${GIT_SHA}
ENV BUILD_TIME=${BUILD_TIME}

COPY --from=init-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/apps ./packages/apps
COPY --from=builder --chown=node:node /app/packages/libs ./packages/libs
COPY --from=builder --chown=node:node /app/packages/tooling/app-shell/ ./packages/tooling/app-shell/
COPY --from=builder --chown=node:node /app/packages/tooling/openmrs/ ./packages/tooling/openmrs/
COPY --from=builder --chown=node:node /app/packages/tooling/scripts/ ./packages/tooling/scripts/
COPY --chown=node:node config/ ./config/
COPY --chown=node:node assets/ ./assets/

USER node

CMD ["node", "packages/tooling/scripts/assemble-importmap.js"]

# Stage 4: Precompiled SPA artifact
# Produces a self-contained /app/dist/spa tree suitable for static nginx serving.
FROM builder AS spa-artifact
WORKDIR /app

ENV NODE_ENV=production
ENV SPA_OUTPUT_DIR=/app/dist/spa
ENV API_URL=/openmrs
ENV SPA_PATH=/openmrs/spa
ENV SPA_CONFIG_URLS=/openmrs/spa/frontend.json
ENV SPA_DEFAULT_LOCALE=es
ENV SIHSALUS_PUBLIC_SPA_URL=

# Build provenance — assemble runs here at build time, so env is enough.
ARG APP_VERSION=""
ARG GIT_SHA=""
ARG BUILD_TIME=""
ENV APP_VERSION=${APP_VERSION}
ENV GIT_SHA=${GIT_SHA}
ENV BUILD_TIME=${BUILD_TIME}

COPY config/ ./config/
COPY assets/ ./assets/

RUN yarn assemble

# Stage 5: Lightweight precompiled SPA server
FROM nginx:1.31-alpine AS spa-nginx

RUN apk upgrade --no-cache

COPY config/nginx.spa.conf /etc/nginx/conf.d/default.conf
COPY --from=spa-artifact /app/dist/spa/ /usr/share/nginx/html/
