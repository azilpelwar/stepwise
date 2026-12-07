# UI image: build the static bundle with Node, serve it with nginx (port 80, published as 8080).

# The repo's docs/auto folder. docker-compose.yml passes it as the `autodocs` build context; a plain
# `docker build web` gets this empty stage instead. vite.config.ts links docs/auto/REPORT.md on the About page
# only when the file exists (FR-44).
FROM scratch AS autodocs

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
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
