# API image: build TypeScript, then run the compiled server as the non-root `node` user.
FROM node:25-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:25-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node migrations ./migrations
# Content source of truth, validated and seeded at startup (CT-5, D-005).
COPY --chown=node:node content ./content
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
