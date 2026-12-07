# UI image: build the static bundle with Node, serve it with nginx (port 80, published as 8080).

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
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
