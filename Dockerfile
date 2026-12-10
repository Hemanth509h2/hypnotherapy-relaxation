# Development image for docker-compose.yml: the repo with its dependencies
# installed. The API runs under `wrangler dev --local` (the Workers runtime,
# workerd, needs glibc: hence Debian, not Alpine) and the site under Vite.
FROM node:24-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV WRANGLER_SEND_METRICS=false
WORKDIR /app

# Dependencies first, so editing code does not reinstall them.
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci

COPY . .
