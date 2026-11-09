FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server apps/server
COPY packages packages

RUN corepack pnpm --filter @catan/server... install --frozen-lockfile
RUN corepack pnpm --filter @catan/server build

# The server build bundles the workspace packages and leaves ws external.
RUN mkdir -p /runtime/node_modules \
    && cp -RL apps/server/node_modules/ws /runtime/node_modules/ws

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
COPY --from=build /app/apps/server/package.json ./
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /runtime/node_modules ./node_modules

USER node
EXPOSE 8787
CMD ["node", "dist/server.js"]
