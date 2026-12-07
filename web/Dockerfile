# UI image: build the static bundle with Node, serve it with nginx (port 80, published as 8080).

# The repo's docs/auto folder. docker-compose.yml passes it as the `autodocs` build context (additional_contexts),
# which replaces the stage below. A plain `docker build web` (classic builder or BuildKit) gets this stage instead:
# a real, near-empty layer holding only `.keep`. vite.config.ts links docs/auto/REPORT.md on the About page only
# when the file exists (FR-44).
FROM busybox AS autodocs-empty
RUN mkdir -p /x && touch /x/.keep

FROM scratch AS autodocs
COPY --from=autodocs-empty /x/ /

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
COPY --from=autodocs . /docs/auto/
# Public repository base URL for the About page links (FR-44). Empty = file names without links.
ARG VITE_REPO_URL=
ENV VITE_REPO_URL=$VITE_REPO_URL
RUN npm run build

FROM nginx:alpine
# nginx.conf is an envsubst template (nginx image entrypoint): rendered to /etc/nginx/conf.d/default.conf at start.
# Only HOST_PROXY_* variables are substituted, so nginx's own $variables are never touched.
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV NGINX_ENVSUBST_FILTER=^HOST_PROXY_
# Address or CIDR of the host's reverse proxy (NFR-7), trusted for X-Forwarded-For. docker-compose.yml sets it; this
# default (the compose network's gateway) is only for a plain `docker run` on that network.
ENV HOST_PROXY_CIDR=172.30.240.1/32
COPY --from=build /app/dist /usr/share/nginx/html
# CSP header with the theme script hash, written by the Vite build (web/vite-csp.ts, NFR-5).
COPY --from=build /app/dist-nginx/csp.conf /etc/nginx/stepwise-csp.conf
EXPOSE 80
