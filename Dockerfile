# API image: build TypeScript, then run the compiled server as the non-root `node` user.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node migrations ./migrations
# Content source of truth, validated and seeded at startup (CT-5, D-005).
COPY --chown=node:node content ./content
# The app runs with plain `node`, so drop the npm CLI the base image ships: its bundled packages (tar, cross-spawn and
# others) are what the weekly image scan flags, and they are never used at runtime.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
